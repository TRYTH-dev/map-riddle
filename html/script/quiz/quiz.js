const params = new URLSearchParams(window.location.search);
const rawId = params.get("spot_id") || params.get("id") || params.get("spot");
const spotId = Number(rawId);
const paramSpotName = params.get("name") || "";

let quizzes = [];
let canonicalSpotName = "";
let badgeData = null; // badge.sql から取得したバッジ情報を保持
let currentIndex = 0;
let answerRecords = []; // 各問題の解答履歴（DB保存・サーバー採点用）
let verifiedUserCoords = null; // GPSゲート通過時の座標
let isAdminGateSkipped = false; // 管理者例外でGPSゲートをスキップしたか
let quizMode = "challenge";
let effectiveRadiusM = 50;
let hintTicketCount = null;
let isCurrentQuestionAnswered = false;

const QUIZ_ALLOWED_RADIUS_M = 50;
const GEOLOCATION_OPTIONS = { timeout: 10000, enableHighAccuracy: true };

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

function formatDistanceM(meters) {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)}km`;
  }
  return `${meters.toFixed(1)}m`;
}

function setPeekBannerVisible(visible) {
  const banner = document.getElementById("peek-banner");
  if (!banner) return;
  banner.style.display = visible ? "block" : "none";
}

function getFallbackUrlCoords() {
  const rawLat = params.get("lat");
  const rawLng = params.get("lng");
  if (rawLat === null || rawLng === null || rawLat.trim() === "" || rawLng.trim() === "") {
    return null;
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  return { lat, lng };
}

async function checkAdminGateSkip() {
  // 管理者例外の判定（tryth.dev@gmail.com かつ 50m当たり判定OFF）
  try {
    const res = await fetch("api/retarn.php", { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      const email = (data?.user?.email || "").trim().toLowerCase();
      if (data?.isLinked && email === "tryth.dev@gmail.com" && localStorage.getItem("admin_radius_50m") === "false") {
        return true;
      }
    }
  } catch (err) {
    console.warn("管理者例外確認スキップ:", err);
  }
  return false;
}

function acquireUserCoords() {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) {
      resolve(getFallbackUrlCoords());
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        resolve(getFallbackUrlCoords());
      },
      GEOLOCATION_OPTIONS
    );
  });
}

function showGateBlocked(message, options = {}) {
  setPeekBannerVisible(false);
  const titleEl = document.getElementById("spot-title");
  if (titleEl && titleEl.textContent === "読み込み中...") {
    if (paramSpotName) {
      canonicalSpotName = paramSpotName;
      titleEl.textContent = localizeQuizSpotName(canonicalSpotName);
    } else {
      titleEl.textContent = `スポット ID: ${spotId}`;
    }
  }
  document.getElementById("question-progress").textContent = "";
  document.getElementById("question-text").textContent = message;
  const hintArea = document.getElementById("hint-area");
  if (hintArea) hintArea.innerHTML = "";

  const choicesBox = document.getElementById("choices-box");
  choicesBox.innerHTML = "";

  const peekCount = Number(options.peekTicketCount || 0);
  if (options.loggedIn === true && peekCount >= 1 && typeof options.onUsePeek === "function") {
    const peekBtn = document.createElement("button");
    peekBtn.type = "button";
    peekBtn.className = "action-btn peek-use-btn";
    peekBtn.textContent = `おためしチケットを使う（残り${peekCount}枚）`;
    peekBtn.addEventListener("click", () => options.onUsePeek(peekBtn));
    choicesBox.appendChild(peekBtn);
  }

  const backLink = document.createElement("a");
  backLink.href = "map.html";
  backLink.className = "action-btn";
  backLink.textContent = "マップに戻る";
  choicesBox.appendChild(backLink);
}

async function runGpsGate(spotLat, spotLng) {
  document.getElementById("question-text").textContent = "現在地を確認中…";
  document.getElementById("choices-box").innerHTML = "";
  const hintArea = document.getElementById("hint-area");
  if (hintArea) hintArea.innerHTML = "";

  if (!isAdminGateSkipped) {
    isAdminGateSkipped = await checkAdminGateSkip();
  }
  if (isAdminGateSkipped) {
    showQuestion();
    return;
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
        showGateBlocked(`スポットから離れています。スポットの近く（半径50m以内）で挑戦してください。（現在地から約 ${formatDistanceM(dist)}）`);
      }
    },
    () => {
      showGateBlocked("位置情報が取得できないためクイズを開始できません。位置情報を許可して再読み込みしてください。");
    },
    GEOLOCATION_OPTIONS
  );
}

async function fetchQuizzesPayload(coords) {
  const apiUrl = new URL("api/get_quizzes.php", window.location.href);
  apiUrl.searchParams.set("spot_id", String(spotId));
  if (coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng)) {
    apiUrl.searchParams.set("lat", String(coords.lat));
    apiUrl.searchParams.set("lng", String(coords.lng));
  }

  try {
    const res = await fetch(apiUrl.toString(), { credentials: "include" });
    if (res.status === 403) {
      const errData = await res.json().catch(() => null);
      return { kind: "forbidden", status: 403, data: errData };
    }
    if (!res.ok) {
      return { kind: "error", reason: `HTTP ${res.status}` };
    }
    const payload = await res.json().catch(() => null);
    if (!payload || typeof payload !== "object" || Array.isArray(payload) || !Array.isArray(payload.quizzes)) {
      return { kind: "error", reason: "invalid response format" };
    }
    return { kind: "ok", payload };
  } catch (err) {
    return { kind: "error", reason: err?.message || "network error" };
  }
}

async function loadQuizzesAndStart(coords, badgeFetchPromise) {
  const apiResult = await fetchQuizzesPayload(coords);

  if (apiResult.kind === "forbidden") {
    const errData = apiResult.data || {};
    const msg = typeof errData.message === "string" && errData.message
      ? errData.message
      : "スポットから離れています";
    const loggedIn = Boolean(errData.logged_in);
    const peekCount = Number(errData.peek_ticket_count || 0);

    showGateBlocked(msg, {
      loggedIn,
      peekTicketCount: peekCount,
      onUsePeek: async (btn) => {
        btn.disabled = true;
        try {
          const useRes = await fetch("api/items/use.php", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ item_code: "peek_ticket", spot_id: spotId })
          });
          const useData = await useRes.json().catch(() => null);
          if (!useRes.ok || !useData || useData.status !== "success") {
            alert(useData?.message || "おためしチケットの使用に失敗しました");
            btn.disabled = false;
            return;
          }
          await loadQuizzesAndStart(coords, badgeFetchPromise);
        } catch (err) {
          console.error("おためしチケット使用エラー:", err);
          alert("おためしチケットの使用に失敗しました");
          btn.disabled = false;
        }
      }
    });
    return;
  }

  const badgeSqlText = await badgeFetchPromise;
  if (badgeSqlText) {
    badgeData = parseBadgeSql(badgeSqlText, spotId);
  }

  if (apiResult.kind === "ok" && apiResult.payload.quizzes.length > 0) {
    const { payload } = apiResult;
    const rows = payload.quizzes;
    quizzes = rows
      .map((row) => ({
        id: Number(row.id),
        question_text: row.question_text || "",
        choice_1: row.choice_1 || "",
        choice_2: row.choice_2 || "",
        choice_3: row.choice_3 || "",
        choice_4: row.choice_4 || "",
        question_order: Number(row.question_order || 0),
        hint_used: Boolean(row.hint_used),
        hint_eliminated_choice:
          row.hint_eliminated_choice !== null && row.hint_eliminated_choice !== undefined
            ? Number(row.hint_eliminated_choice)
            : null
      }))
      .sort((a, b) => a.question_order - b.question_order);

    quizMode = payload.mode === "peek" ? "peek" : "challenge";
    effectiveRadiusM = Number(payload.effective_radius_m) || QUIZ_ALLOWED_RADIUS_M;
    hintTicketCount =
      payload.hint_ticket_count === null || payload.hint_ticket_count === undefined
        ? null
        : Number(payload.hint_ticket_count);
    currentIndex = 0;
    answerRecords = [];

    canonicalSpotName = rows[0].spot_name || paramSpotName || `スポット ID: ${spotId}`;
    document.getElementById("spot-title").textContent = localizeQuizSpotName(canonicalSpotName);
    setPeekBannerVisible(quizMode === "peek");
    showQuestion();
    return;
  }

  // 200かつ0件、またはネットワーク/500/JSON不正時は seed_spots_quiz.sql へフォールバック
  const reason = apiResult.kind === "ok" ? "empty rows" : apiResult.reason;
  quizMode = "challenge";
  effectiveRadiusM = QUIZ_ALLOWED_RADIUS_M;
  hintTicketCount = null;
  setPeekBannerVisible(false);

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

  if (apiResult.kind !== "ok") {
    throw new Error(`get_quizzes.php failed (${reason}) and no seed data`);
  }

  document.getElementById("question-text").textContent = "このスポットのクイズは登録されていません。";
  document.getElementById("choices-box").innerHTML = '<a href="map.html" class="action-btn">マップに戻る</a>';
}

async function initQuizPage() {
  const badgeFetchPromise = fetch("badge.sql")
    .then(res => (res.ok ? res.text() : ""))
    .catch(err => {
      console.warn("badge.sql 読み込みスキップ:", err);
      return "";
    });

  document.getElementById("question-text").textContent = "現在地を確認中…";
  document.getElementById("choices-box").innerHTML = "";
  const hintArea = document.getElementById("hint-area");
  if (hintArea) hintArea.innerHTML = "";
  setPeekBannerVisible(false);

  isAdminGateSkipped = await checkAdminGateSkip();
  let coords = null;
  if (!isAdminGateSkipped) {
    coords = await acquireUserCoords();
    if (!coords) {
      showGateBlocked("位置情報が取得できないためクイズを開始できません。位置情報を許可して再読み込みしてください。");
      return;
    }
    verifiedUserCoords = coords;
  }

  await loadQuizzesAndStart(coords, badgeFetchPromise);
}

if (!spotId) {
  const alertMsg = typeof KobeLanguage !== "undefined"
    ? KobeLanguage.text("スポットが指定されていません")
    : "スポットが指定されていません";
  alert(alertMsg);
  window.location.href = "map.html";
} else {
  initQuizPage().catch(err => {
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
  const rows = extractSqlInsertRows(sql);
  for (const cols of rows) {
    if (Number(cols[0]) === targetSpotId) {
      return parseBadgeSqlRow(cols);
    }
  }
  return null;
}

function applyEliminatedChoiceStyle(choiceNum) {
  const choicesBox = document.getElementById("choices-box");
  if (!choicesBox) return;
  const targetBtn = choicesBox.querySelector(`button[data-choice-num="${Number(choiceNum)}"]`);
  if (targetBtn) {
    targetBtn.disabled = true;
    targetBtn.classList.add("is-eliminated");
  }
}

function renderHintArea() {
  const hintArea = document.getElementById("hint-area");
  if (!hintArea) return;
  hintArea.innerHTML = "";

  if (quizMode !== "challenge" || hintTicketCount === null) {
    return;
  }

  const q = quizzes[currentIndex];
  if (!q) return;

  if (q.hint_used) {
    const statusEl = document.createElement("span");
    statusEl.className = "hint-status";
    statusEl.textContent = "ヒント使用済み";
    hintArea.appendChild(statusEl);
    return;
  }

  if (hintTicketCount > 0) {
    const hintBtn = document.createElement("button");
    hintBtn.type = "button";
    hintBtn.className = "hint-btn";
    hintBtn.textContent = `ヒントチケットを使う（残り${hintTicketCount}枚）`;
    hintBtn.disabled = isCurrentQuestionAnswered;
    hintBtn.addEventListener("click", async () => {
      if (isCurrentQuestionAnswered) return;
      hintBtn.disabled = true;

      const payload = {
        item_code: "hint_ticket",
        quiz_id: q.id
      };
      if (verifiedUserCoords) {
        payload.lat = verifiedUserCoords.lat;
        payload.lng = verifiedUserCoords.lng;
      }

      try {
        const res = await fetch("api/items/use.php", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || data.status !== "success") {
          alert(data?.message || "ヒントチケットの使用に失敗しました");
          if (!isCurrentQuestionAnswered) {
            hintBtn.disabled = false;
          }
          return;
        }

        const eliminatedChoice = Number(data.eliminated_choice);
        q.hint_used = true;
        q.hint_eliminated_choice = eliminatedChoice;
        if (typeof data.remaining === "number" && Number.isFinite(data.remaining)) {
          hintTicketCount = data.remaining;
        } else {
          hintTicketCount = Math.max(0, hintTicketCount - 1);
        }

        applyEliminatedChoiceStyle(eliminatedChoice);
        renderHintArea();
      } catch (err) {
        console.error("ヒントチケット使用エラー:", err);
        alert("ヒントチケットの使用に失敗しました");
        if (!isCurrentQuestionAnswered) {
          hintBtn.disabled = false;
        }
      }
    });
    hintArea.appendChild(hintBtn);
    return;
  }

  const emptyEl = document.createElement("span");
  emptyEl.className = "hint-status";
  emptyEl.textContent = "ヒントチケットがありません";
  hintArea.appendChild(emptyEl);
}

function showQuestion() {
  const q = quizzes[currentIndex];
  isCurrentQuestionAnswered = false;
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
    btn.dataset.choiceNum = String(choiceNum);
    btn.textContent = `${choiceNum}. ${choiceText}`;
    btn.onclick = () => checkAnswer(choiceNum, btn);
    choicesBox.appendChild(btn);
  });

  if (
    quizMode === "challenge" &&
    hintTicketCount !== null &&
    q.hint_used &&
    Number(q.hint_eliminated_choice) >= 1
  ) {
    applyEliminatedChoiceStyle(q.hint_eliminated_choice);
  }

  renderHintArea();
}

function checkAnswer(selectedNum, clickedBtn) {
  const q = quizzes[currentIndex];
  isCurrentQuestionAnswered = true;
  const allButtons = document.getElementById("choices-box").querySelectorAll("button");

  allButtons.forEach((btn) => {
    btn.disabled = true;
  });

  const hintArea = document.getElementById("hint-area");
  if (hintArea) {
    hintArea.querySelectorAll("button").forEach((btn) => {
      btn.disabled = true;
    });
  }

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
    img.decoding = "async";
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

    if (quizMode === "peek") {
      setPeekBannerVisible(false);
      document.getElementById("score-text").textContent = "おためしが終了しました";
      if (badgeMsgEl) {
        badgeMsgEl.textContent = "おためし中はバッジを獲得できません。現地で挑戦してみよう！";
      }
      return;
    }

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