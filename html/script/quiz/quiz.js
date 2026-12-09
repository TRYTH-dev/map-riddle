const params = new URLSearchParams(window.location.search);
const rawId = params.get("spot_id") || params.get("id") || params.get("spot");
const spotId = Number(rawId);

let quizzes = [];
let canonicalSpotName = "";
let badgeData = null; // badge.sql から取得したバッジ情報を保持
let currentIndex = 0;
let answerRecords = []; // 各問題の解答履歴（DB保存・サーバー採点用）
let verifiedUserCoords = null; // GPSゲート通過時の座標
let isAdminGateSkipped = false; // 管理者例外でGPSゲートをスキップしたか

const QUIZ_ALLOWED_RADIUS_M = 50;

function localizeQuizSpotName(name) {
  if (!name) return "";
  return typeof KobeLanguage !== "undefined" && typeof KobeLanguage.text === "function"
    ? KobeLanguage.text(name)
    : name;
}

function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
  const earthRadiusM = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return earthRadiusM * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

function showGateBlocked(message) {
  document.getElementById("question-progress").textContent = "";
  document.getElementById("question-text").textContent = message;
  document.getElementById("choices-box").innerHTML = '<a href="map.html" class="action-btn">マップに戻る</a>';
}

async function runGpsGate(spotLat, spotLng) {
  document.getElementById("question-text").textContent = "現在地を確認中…";
  document.getElementById("choices-box").innerHTML = "";

  // 管理者例外の判定（tryth.dev@gmail.com かつ 50m当たり判定OFF）
  try {
    const res = await fetch("api/retarn.php", { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      const email = (data?.user?.email || "").trim().toLowerCase();
      if (data?.isLinked && email === "tryth.dev@gmail.com" && localStorage.getItem("admin_radius_50m") === "false") {
        isAdminGateSkipped = true;
        showQuestion();
        return;
      }
    }
  } catch (err) {
    console.warn("管理者例外確認スキップ:", err);
  }

  if (!Number.isFinite(spotLat) || !Number.isFinite(spotLng) || !("geolocation" in navigator)) {
    showGateBlocked("位置情報が取得できないためクイズを開始できません。位置情報を許可して再読み込みしてください。");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const userLat = pos.coords.latitude;
      const userLng = pos.coords.longitude;
      const dist = calculateDistanceMeters(userLat, userLng, spotLat, spotLng);
      if (dist <= QUIZ_ALLOWED_RADIUS_M) {
        verifiedUserCoords = { lat: userLat, lng: userLng };
        showQuestion();
      } else {
        showGateBlocked(`スポットから離れています。スポットの近く（半径50m以内）で挑戦してください。（現在地から約 ${Math.round(dist)}m）`);
      }
    },
    () => {
      showGateBlocked("位置情報が取得できないためクイズを開始できません。位置情報を許可して再読み込みしてください。");
    },
    { timeout: 10000, enableHighAccuracy: true }
  );
}

if (!spotId) {
  const alertMsg = typeof KobeLanguage !== "undefined"
    ? KobeLanguage.text("スポットが指定されていません")
    : "スポットが指定されていません";
  alert(alertMsg);
  window.location.href = "map.html";
} else {
  // DB API (get_quizzes.php) と badge.sql を同時に読み込む（API失敗/0件時は seed_spots_quiz.sql へフォールバック）
  const apiFetchPromise = fetch(`api/get_quizzes.php?spot_id=${encodeURIComponent(spotId)}`, {
    credentials: "include"
  })
    .then(async (res) => {
      if (!res.ok) {
        return { ok: false, reason: `HTTP ${res.status}` };
      }
      const rows = await res.json();
      if (!Array.isArray(rows)) {
        return { ok: false, reason: "invalid response format" };
      }
      return { ok: true, rows };
    })
    .catch((err) => ({ ok: false, reason: err?.message || "network error" }));

  const badgeFetchPromise = fetch("badge.sql")
    .then(res => (res.ok ? res.text() : ""))
    .catch(err => {
      console.warn("badge.sql 読み込みスキップ:", err);
      return "";
    });

  Promise.all([apiFetchPromise, badgeFetchPromise])
    .then(async ([apiResult, badgeSqlText]) => {
      // badge.sql から該当スポットのバッジ情報を取得
      if (badgeSqlText) {
        badgeData = parseBadgeSql(badgeSqlText, spotId);
      }

      if (apiResult.ok && apiResult.rows.length > 0) {
        const rows = apiResult.rows;
        quizzes = rows
          .map((row) => ({
            id: Number(row.id),
            question_text: row.question_text || "",
            choice_1: row.choice_1 || "",
            choice_2: row.choice_2 || "",
            choice_3: row.choice_3 || "",
            choice_4: row.choice_4 || "",
            question_order: Number(row.question_order || 0)
          }))
          .sort((a, b) => a.question_order - b.question_order);

        canonicalSpotName = rows[0].spot_name || `スポット ID: ${spotId}`;
        document.getElementById("spot-title").textContent = localizeQuizSpotName(canonicalSpotName);
        runGpsGate(Number(rows[0].latitude), Number(rows[0].longitude));
        return;
      }

      const reason = apiResult.ok ? "empty rows" : apiResult.reason;
      const seedRes = await fetch("seed_spots_quiz.sql");
      if (!seedRes.ok) {
        throw new Error(`get_quizzes.php(${reason}) / seed_spots_quiz.sql HTTPエラー: ${seedRes.status}`);
      }
      const quizSqlText = await seedRes.text();
      const result = parseSeedSql(quizSqlText, spotId);
      quizzes = result.quizzes;
      canonicalSpotName = result.spotName;
      document.getElementById("spot-title").textContent = localizeQuizSpotName(canonicalSpotName);

      if (quizzes.length > 0) {
        console.warn(`[quiz] get_quizzes.php フォールバック発動 (spot_id=${spotId}):`, reason);
        runGpsGate(result.lat, result.lng);
        return;
      }

      if (!apiResult.ok) {
        throw new Error(`get_quizzes.php failed (${reason}) and no seed data`);
      }

      document.getElementById("question-text").textContent = "このスポットのクイズは登録されていません。";
      document.getElementById("choices-box").innerHTML = '<a href="map.html" class="action-btn">マップに戻る</a>';
    })
    .catch(err => {
      console.error("クイズデータ読み込みエラー:", err);
      document.getElementById("spot-title").textContent = "読み込みエラー";
      document.getElementById("question-text").textContent = "クイズデータの読み込みに失敗しました。";
      document.getElementById("choices-box").innerHTML = '<a href="map.html" class="action-btn">マップに戻る</a>';
    });
}

// SQLパース共通ヘルパーは script/common/sql-utils.js の splitSqlValues / stripSqlComments / extractSqlValueRows を利用

function parseSeedSql(sql, targetSpotId) {
  const cleanSql = stripSqlComments(sql);
  let spotName = `スポット ID: ${targetSpotId}`;
  let spotLat = NaN;
  let spotLng = NaN;
  const matchedQuizzes = [];

  // 1. spots テーブルからスポット名・座標を取得
  const spotsRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?spots[`"]?[\s\S]*?VALUES\s*([\s\S]*?)(?:ON\s+DUPLICATE|;)/gi;
  let sMatch;
  while ((sMatch = spotsRegex.exec(cleanSql)) !== null) {
    const rowMatches = extractSqlValueRows(sMatch[1]);
    for (const rowStr of rowMatches) {
      const cols = splitSqlValues(rowStr.slice(1, -1));
      if (Number(cols[0]) === targetSpotId) {
        spotName = cols[1] || spotName;
        spotLat = Number(cols[4]);
        spotLng = Number(cols[5]);
      }
    }
  }

  // 2-A. quizzes テーブル（INSERT INTO quizzes (...) SELECT ... WHERE NOT EXISTS 形式）
  const quizSelectRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?quizzes[`"]?\s*\([^)]+\)\s*SELECT\s+([\s\S]*?)\s+WHERE\s+NOT\s+EXISTS[\s\S]*?;/gi;
  let qMatch;
  while ((qMatch = quizSelectRegex.exec(cleanSql)) !== null) {
    const cols = splitSqlValues(qMatch[1]);
    if (Number(cols[0]) === targetSpotId) {
      matchedQuizzes.push({
        id: null,
        question_text: cols[1],
        choice_1: cols[2],
        choice_2: cols[3],
        choice_3: cols[4],
        choice_4: cols[5],
        question_order: Number(cols[8] || 0)
      });
    }
  }

  // 2-B. quizzes テーブル（INSERT INTO quizzes (...) VALUES (...), (...) 形式）
  const quizValuesRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?quizzes[`"]?(?:\s*\(([^)]+)\))?\s*VALUES\s*([\s\S]*?)(?:ON\s+DUPLICATE|;)/gi;
  let vMatch;
  while ((vMatch = quizValuesRegex.exec(cleanSql)) !== null) {
    const colNames = vMatch[1]
      ? vMatch[1].split(",").map(c => c.replace(/[`"\s]/g, "").toLowerCase())
      : ["id", "spot_id", "question_text", "choice_1", "choice_2", "choice_3", "choice_4", "correct_choice", "explanation", "question_order"];

    const idIdx = colNames.indexOf("id");
    const spotIdx = colNames.indexOf("spot_id");
    const qTextIdx = colNames.indexOf("question_text");
    const c1Idx = colNames.indexOf("choice_1");
    const c2Idx = colNames.indexOf("choice_2");
    const c3Idx = colNames.indexOf("choice_3");
    const c4Idx = colNames.indexOf("choice_4");
    const ordIdx = colNames.indexOf("question_order");

    const rowMatches = extractSqlValueRows(vMatch[2]);
    for (const rowStr of rowMatches) {
      const cols = splitSqlValues(rowStr.slice(1, -1));
      if (spotIdx !== -1 && Number(cols[spotIdx]) === targetSpotId) {
        matchedQuizzes.push({
          id: idIdx !== -1 && cols[idIdx] !== null ? Number(cols[idIdx]) : null,
          question_text: cols[qTextIdx] || "",
          choice_1: cols[c1Idx] || "",
          choice_2: cols[c2Idx] || "",
          choice_3: cols[c3Idx] || "",
          choice_4: cols[c4Idx] || "",
          question_order: ordIdx !== -1 ? Number(cols[ordIdx] || 0) : matchedQuizzes.length + 1
        });
      }
    }
  }

  matchedQuizzes.sort((a, b) => a.question_order - b.question_order);

  return { spotName, lat: spotLat, lng: spotLng, quizzes: matchedQuizzes };
}

// badge.sql から対象 spot_id のバッジ情報（画像パス含む）を抽出
function parseBadgeSql(sql, targetSpotId) {
  const cleanSql = stripSqlComments(sql);

  const parseRow = (cols) => {
    if (Number(cols[0]) !== targetSpotId) return null;

    // 4列目に .png や / が含まれる場合は画像パス形式: (id, spot_name, file_name, image_path)
    const col3 = cols[3] || "";
    const isImagePath = /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(col3) || col3.includes("/");

    if (isImagePath) {
      return {
        id: Number(cols[0]),
        name: cols[1] || "",
        fileName: cols[2] || "",
        imagePath: col3, // 例: "badgepng/01_神戸ポートタワー.png"
        description: "",
        icon: "🏅"
      };
    } else {
      // 従来形式: (id, name, description, icon)
      return {
        id: Number(cols[0]),
        name: cols[1] || "",
        fileName: "",
        imagePath: "",
        description: cols[2] || "",
        icon: col3 || "🏅"
      };
    }
  };

  // パターン1: INSERT INTO badges ... VALUES (...), (...)
  const valuesRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?\w*[`"]?[\s\S]*?VALUES\s*([\s\S]*?)(?:ON\s+DUPLICATE|;)/gi;
  let vMatch;
  while ((vMatch = valuesRegex.exec(cleanSql)) !== null) {
    const rowMatches = extractSqlValueRows(vMatch[1]);
    for (const rowStr of rowMatches) {
      const parsed = parseRow(splitSqlValues(rowStr.slice(1, -1)));
      if (parsed) return parsed;
    }
  }

  // パターン2: INSERT INTO badges ... SELECT ... WHERE NOT EXISTS
  const selectRegex = /INSERT\s+INTO\s+[`"]?\w*[`"]?[\s\S]*?SELECT\s+([\s\S]*?)\s+WHERE\s+NOT\s+EXISTS[\s\S]*?;/gi;
  let sMatch;
  while ((sMatch = selectRegex.exec(cleanSql)) !== null) {
    const parsed = parseRow(splitSqlValues(sMatch[1]));
    if (parsed) return parsed;
  }

  return null;
}

function showQuestion() {
  const q = quizzes[currentIndex];
  document.getElementById("question-progress").textContent = `${currentIndex + 1} / ${quizzes.length} 問目`;
  document.getElementById("question-text").textContent = q.question_text;
  document.getElementById("feedback-box").style.display = "none";

  const choicesBox = document.getElementById("choices-box");
  choicesBox.innerHTML = "";

  const choices = [q.choice_1, q.choice_2, q.choice_3, q.choice_4];
  choices.forEach((choiceText, index) => {
    const choiceNum = index + 1;
    const btn = document.createElement("button");
    btn.className = "choice-btn";
    btn.textContent = `${choiceNum}. ${choiceText}`;
    btn.onclick = () => checkAnswer(choiceNum, btn);
    choicesBox.appendChild(btn);
  });
}

function checkAnswer(selectedNum, clickedBtn) {
  const q = quizzes[currentIndex];
  const allButtons = document.getElementById("choices-box").querySelectorAll("button");

  allButtons.forEach((btn) => {
    btn.disabled = true;
  });

  if (clickedBtn) {
    clickedBtn.style.background = "#e0f2fe";
    clickedBtn.style.borderColor = "#0284c7";
  }

  // DB保存・サーバー採点用に選択内容のみ記録（正誤・正解番号はサーバーから受け取る）
  answerRecords.push({
    quiz_id: q.id,
    question_order: q.question_order || (currentIndex + 1),
    selected_choice: selectedNum
  });

  const resultEl = document.getElementById("feedback-result");
  const explanationEl = document.getElementById("explanation-text");
  if (resultEl) {
    resultEl.textContent = "";
    resultEl.style.display = "none";
  }
  if (explanationEl) {
    explanationEl.textContent = "";
    explanationEl.style.display = "none";
  }
  document.getElementById("next-btn").textContent = (currentIndex + 1 < quizzes.length) ? "次の問題へ" : "結果を見る";
  document.getElementById("feedback-box").style.display = "block";
}

function saveBadgeEarned(targetSpotId, fallbackTitle) {
  const key = "collectedStamps";
  let saved = {};
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      saved = parsed;
    }
  } catch (_) {
    saved = {};
  }
  const now = new Date();
  const dateStr = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join(".");

  // badge.sql から取得できた情報（imagePath含む）を優先して保存
  saved[String(targetSpotId)] = {
    isCollected: true,
    date: dateStr,
    name: badgeData?.name || fallbackTitle || "",
    description: badgeData?.description || "",
    imagePath: badgeData?.imagePath || "",
    icon: badgeData?.icon || "🏅"
  };

  localStorage.setItem(key, JSON.stringify(saved));
}

// 獲得したバッジ画像をアニメーション付きで表示する関数
function renderBadgeAnimation(targetEl, badge, spotTitle) {
  const name = badge?.name || `${spotTitle} バッジ`;
  const imgSrc = badge?.imagePath || "";

  targetEl.innerHTML = "";

  const wrapper = document.createElement("div");
  wrapper.className = "badge-get-container";

  if (imgSrc) {
    const imgWrap = document.createElement("div");
    imgWrap.className = "badge-img-wrapper";

    const img = document.createElement("img");
    img.src = imgSrc;
    img.alt = name;
    img.className = "badge-pop-img";
    img.onerror = () => {
      imgWrap.innerHTML = `<span class="badge-fallback-icon">${badge?.icon || "🏅"}</span>`;
    };

    imgWrap.appendChild(img);
    wrapper.appendChild(imgWrap);
  } else {
    const fallback = document.createElement("div");
    fallback.className = "badge-fallback-icon";
    fallback.textContent = badge?.icon || "🎉";
    wrapper.appendChild(fallback);
  }

  const textEl = document.createElement("p");
  textEl.className = "badge-get-text";
  textEl.textContent = `「${name}」を獲得しました！スタンプ帳で確認できます。`;
  wrapper.appendChild(textEl);

  targetEl.appendChild(wrapper);
}

// データベース（quiz_logs / user_badges）へ結果を送信し、サーバー採点結果を受け取る
async function saveQuizResultToDb(targetSpotId, answers) {
  const payload = {
    spot_id: targetSpotId,
    total_questions: quizzes.length,
    answers: answers
  };
  if (!isAdminGateSkipped && verifiedUserCoords) {
    payload.lat = verifiedUserCoords.lat;
    payload.lng = verifiedUserCoords.lng;
  }

  try {
    const res = await fetch("api/save_quiz_result.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      console.error("クイズ・バッジのDB保存エラー:", res.status, data);
    } else {
      console.log("DB保存結果:", data);
    }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    console.error("クイズ・バッジのDB保存エラー:", err);
    return { ok: false, status: 0, data: null };
  }
}

function renderServerQuizResults(serverResults) {
  const reviewEl = document.getElementById("quiz-results-review");
  if (!reviewEl) return;
  reviewEl.innerHTML = "";

  quizzes.forEach((q, idx) => {
    const qOrder = q.question_order || (idx + 1);
    const ans = answerRecords[idx];
    const matched = serverResults.find((r) =>
      (q.id && Number(r.quiz_id) === Number(q.id)) ||
      Number(r.question_order) === Number(qOrder)
    );

    const isCorrect = matched ? matched.is_correct === true : false;
    const item = document.createElement("div");
    item.className = `quiz-review-item ${matched ? (isCorrect ? "is-correct" : "is-wrong") : ""}`;

    const header = document.createElement("div");
    header.className = "quiz-review-header";

    const qNumEl = document.createElement("span");
    qNumEl.textContent = `第${idx + 1}問`;
    const statusEl = document.createElement("span");
    statusEl.className = `quiz-review-status ${matched ? (isCorrect ? "is-correct" : "is-wrong") : ""}`;
    statusEl.textContent = matched ? (isCorrect ? "⭕ 正解" : "❌ 不正解") : "未判定";
    header.appendChild(qNumEl);
    header.appendChild(statusEl);

    const qTextEl = document.createElement("p");
    qTextEl.className = "quiz-review-question";
    qTextEl.textContent = q.question_text || "";

    const ansEl = document.createElement("p");
    ansEl.className = "quiz-review-answer";
    const selectedNum = ans ? Number(ans.selected_choice) : 0;
    const selectedText = selectedNum >= 1 && selectedNum <= 4 ? (q[`choice_${selectedNum}`] || "") : "";
    const correctNum = matched ? Number(matched.correct_choice) : 0;
    const correctText = correctNum >= 1 && correctNum <= 4 ? (q[`choice_${correctNum}`] || "") : "";
    ansEl.textContent = matched
      ? `あなたの回答：${selectedNum}番 ${selectedText} / 正解：${correctNum}番 ${correctText}`
      : `あなたの回答：${selectedNum}番 ${selectedText}`;

    item.appendChild(header);
    item.appendChild(qTextEl);
    item.appendChild(ansEl);

    if (matched && matched.explanation) {
      const expEl = document.createElement("p");
      expEl.className = "quiz-review-explanation";
      expEl.textContent = matched.explanation;
      item.appendChild(expEl);
    }

    reviewEl.appendChild(item);
  });
}

document.getElementById("next-btn").onclick = async () => {
  currentIndex++;
  if (currentIndex < quizzes.length) {
    showQuestion();
  } else {
    document.getElementById("quiz-body").style.display = "none";
    document.getElementById("question-progress").textContent = "完了";
    document.getElementById("result-body").style.display = "block";
    document.getElementById("score-text").textContent = "採点中…";

    const reviewEl = document.getElementById("quiz-results-review");
    if (reviewEl) reviewEl.innerHTML = "";
    const badgeMsgEl = document.getElementById("badge-result-msg");
    if (badgeMsgEl) badgeMsgEl.innerHTML = "";

    const spotTitle = canonicalSpotName;

    // サーバー採点およびDBへの保存を実行
    const saveResult = await saveQuizResultToDb(spotId, answerRecords);

    if (!saveResult.ok) {
      document.getElementById("score-text").textContent = "";
      if (badgeMsgEl) {
        badgeMsgEl.textContent = saveResult.status === 403
          ? "スポットから離れているため結果を保存できませんでした"
          : "結果を保存できませんでした。";
      }
      return;
    }

    const serverResults = Array.isArray(saveResult.data?.results) ? saveResult.data.results : [];
    const correctCount = serverResults.filter((r) => r.is_correct === true).length;
    document.getElementById("score-text").textContent = `${quizzes.length} 問中 ${correctCount} 問正解！`;

    renderServerQuizResults(serverResults);

    const serverCleared = Boolean(saveResult.ok && saveResult.data && saveResult.data.is_cleared === true);

    if (serverCleared) {
      saveBadgeEarned(spotId, spotTitle);
    }

    if (badgeMsgEl) {
      if (serverCleared) {
        renderBadgeAnimation(badgeMsgEl, badgeData, spotTitle);
      } else {
        badgeMsgEl.textContent = "今回はバッジ未獲得です。もう一度挑戦してみよう！";
      }
    }
  }
};

document.addEventListener("change", (event) => {
  if (event.target && event.target.matches("[data-language]") && canonicalSpotName) {
    setTimeout(() => {
      const titleEl = document.getElementById("spot-title");
      if (titleEl) titleEl.textContent = localizeQuizSpotName(canonicalSpotName);
    }, 0);
  }
});