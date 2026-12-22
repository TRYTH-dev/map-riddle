const params = new URLSearchParams(window.location.search);
const rawId = params.get("spot_id") || params.get("id") || params.get("spot");
const spotId = Number(rawId);
const paramSpotName = params.get("name") || "";

let quizzes = [];
let canonicalSpotName = "";
let badgeData = null; // api/spots.php から取得したバッジ情報を保持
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

function playKankoreSound(name, options) {
  if (window.KankoreSound) {
    window.KankoreSound.play(name, options);
  }
}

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

// バッジ情報（名称・画像パス）は api/spots.php から取得する。
// 正解を含む静的SQLファイルはクライアントから参照しない。
async function fetchBadgeInfo() {
  try {
    const res = await fetch("api/spots.php", { credentials: "include" });
    if (!res.ok) return null;
    const payload = await res.json().catch(() => null);
    const rows = payload && Array.isArray(payload.spots) ? payload.spots : [];
    const row = rows.find((r) => Number(r.spot_id) === Number(spotId));
    if (!row) return null;
    return {
      id: Number(row.spot_id),
      name: row.name || "",
      fileName: "",
      imagePath: row.badge_image_path || "",
      description: "",
      icon: "🏅"
    };
  } catch (err) {
    console.warn("バッジ情報の取得をスキップ:", err);
    return null;
  }
}

async function loadQuizzesAndStart(coords, badgeInfoPromise) {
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
            playKankoreSound("error");
            alert(useData?.message || "おためしチケットの使用に失敗しました");
            btn.disabled = false;
            return;
          }
          playKankoreSound("success");
          await loadQuizzesAndStart(coords, badgeInfoPromise);
        } catch (err) {
          console.error("おためしチケット使用エラー:", err);
          playKankoreSound("error");
          alert("おためしチケットの使用に失敗しました");
          btn.disabled = false;
        }
      }
    });
    return;
  }

  badgeData = await badgeInfoPromise;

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

  setPeekBannerVisible(false);

  if (apiResult.kind === "ok") {
    // APIは正常応答だが、対象スポットのクイズが0件。
    // 本文だけでなく見出しも確定状態へ切り替える。見出しを初期値
    // 「読み込み中...」のまま残すと、エラー確定後も読み込み中と
    // 誤認して待ち続けるおそれがある（Issue #407）。
    const titleEl407 = document.getElementById("spot-title");
    if (titleEl407) {
      titleEl407.textContent = paramSpotName
        ? localizeQuizSpotName(paramSpotName)
        : "クイズが登録されていません";
    }
    document.getElementById("question-text").textContent = "このスポットのクイズは登録されていません。";
    document.getElementById("choices-box").innerHTML = '<a href="map.html" class="action-btn">マップに戻る</a>';
    return;
  }

  // API取得に失敗した場合は、正解を含む静的ファイルへフォールバックせず、
  // 理由と再試行の導線を表示して終了する（サーバー側のゲートを迂回させない）。
  console.error(`[quiz] get_quizzes.php 取得失敗 (spot_id=${spotId}):`, apiResult.reason);
  document.getElementById("spot-title").textContent = "読み込みエラー";
  document.getElementById("question-text").textContent = "クイズデータの読み込みに失敗しました。通信環境を確認して、もう一度お試しください。";
  const choicesBox = document.getElementById("choices-box");
  choicesBox.innerHTML = "";
  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.className = "action-btn";
  retryBtn.textContent = "再読み込み";
  retryBtn.addEventListener("click", () => window.location.reload());
  choicesBox.appendChild(retryBtn);
  const backLink = document.createElement("a");
  backLink.href = "map.html";
  backLink.className = "action-btn";
  backLink.textContent = "マップに戻る";
  choicesBox.appendChild(backLink);
}

async function initQuizPage() {
  const badgeInfoPromise = fetchBadgeInfo();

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

  await loadQuizzesAndStart(coords, badgeInfoPromise);
}

// クイズ出題中の中断導線 (Issue #406): 確認ダイアログで保存されない旨を明示する
(function setupQuizInterrupt() {
  const btn = document.getElementById("quiz-interrupt-btn");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const ok = window.confirm("クイズを中断してマップに戻りますか？\n途中解答は保存されません。");
    if (ok) window.location.href = "map.html";
  });
})();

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
          playKankoreSound("error");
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
        playKankoreSound("success");
      } catch (err) {
        console.error("ヒントチケット使用エラー:", err);
        playKankoreSound("error");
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

function setQuizInterruptVisible(visible) {
  const btn = document.getElementById("quiz-interrupt-btn");
  if (btn) btn.style.display = visible ? "" : "none";
}

function showQuestion() {
  setQuizInterruptVisible(true);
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
  if (isCurrentQuestionAnswered) return;
  playKankoreSound("select");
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

  // APIから取得できた情報（imagePath含む）を優先して保存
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


// 保存失敗の理由を、利用者が次に取る行動が分かる分類で返す（Issue #330）。
// サーバー採点は位置検証を通過した場合にのみ返す設計のため、失敗時に
// 正解数をクライアント側で推測表示はしない（正解情報を持っていない）。
function describeSaveFailure(saveResult) {
  const status = Number(saveResult?.status) || 0;
  const serverMessage = typeof saveResult?.data?.message === "string" ? saveResult.data.message : "";
  if (status === 0) {
    return "通信に失敗しました。通信環境を確認してから、保存を再試行してください。";
  }
  if (status === 403) {
    return "スポットから離れているため結果を保存できませんでした。スポットの近くで保存を再試行してください。";
  }
  if (status === 400) {
    return "位置情報または送信データを確認できなかったため保存できませんでした。位置情報を許可した状態で保存を再試行してください。";
  }
  if (status >= 500) {
    return serverMessage
      ? `サーバー側の処理で失敗しました（${serverMessage}）。時間をおいて保存を再試行してください。`
      : "サーバー側の処理で失敗しました。時間をおいて保存を再試行してください。";
  }
  return serverMessage
    ? `結果を保存できませんでした（${serverMessage}）。保存を再試行してください。`
    : "結果を保存できませんでした。保存を再試行してください。";
}

// 保存に失敗したときは、理由の分類と再試行ボタンを必ず表示する（Issue #330）。
// 解答（answerRecords）は保持されているため、再試行は同じ解答で保存だけをやり直す。
function showSaveFailure(saveResult) {
  playKankoreSound("error");
  const scoreEl = document.getElementById("score-text");
  if (scoreEl) scoreEl.textContent = "結果を保存できませんでした";
  const badgeMsgEl = document.getElementById("badge-result-msg");
  if (!badgeMsgEl) return;
  badgeMsgEl.innerHTML = "";

  const msgEl = document.createElement("p");
  msgEl.textContent = describeSaveFailure(saveResult);
  badgeMsgEl.appendChild(msgEl);

  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.className = "action-btn";
  retryBtn.textContent = "保存を再試行する";
  retryBtn.addEventListener("click", async () => {
    retryBtn.disabled = true;
    if (scoreEl) scoreEl.textContent = "保存を再試行中…";
    const retryResult = await saveQuizResultToDb(spotId, answerRecords);
    if (!retryResult.ok) {
      showSaveFailure(retryResult);
      return;
    }
    renderSuccessfulSaveResult(retryResult);
  });
  badgeMsgEl.appendChild(retryBtn);
}

// 保存に成功したときの結果表示（正解数・合否・バッジ等）。初回保存と再試行で共用する。
function renderQuizRewards(data, correctCount) {
  if (data?.status !== "success") return;
  const { level, xp_total: total, xp_gained: gained, rewards = {} } = data;
  if (![level, total, gained].every(Number.isInteger) || level < 1) return;

  const t = localizeQuizSpotName;
  const summary = document.getElementById("quiz-rewards");
  const line = (parent, text) => {
    const row = document.createElement("div");
    row.textContent = text;
    parent.append(row);
  };
  summary.replaceChildren();
  line(summary, `+${gained} XP`);
  // ブースト・獲得済み・実績などで通常の合計と異なる場合は内訳を省略。
  const clearXp = data.is_cleared ? 50 : 0;
  if (gained > 0 && gained === clearXp + correctCount * 30) {
    const parts = [];
    if (clearXp) parts.push(`${t("クリア")} +50`);
    if (correctCount) parts.push(`${t("正解")} +30×${correctCount}`);
    line(summary, parts.join("／"));
  }

  const base = 50 * level * (level - 1);
  const next = base + 100 * level;
  const bar = document.createElement("progress");
  bar.max = next - base;
  const caption = document.createElement("div");
  caption.id = "quiz-xp-caption";
  bar.setAttribute("aria-labelledby", caption.id);
  summary.append(bar, caption);
  function showProgress(maxed) {
    bar.value = maxed ? bar.max : total - base;
    const label = maxed ? t("最大レベル到達")
      : t("次のレベルまであと {xp} XP").replace("{xp}", next - total);
    caption.textContent = `Lv${level}／${label}`;
  }
  showProgress(total >= next);
  // 上限はスポット数で変動するため、既存のプロフィール応答で確認する。
  fetch("api/profile_summary.php", { cache: "no-store" })
    .then(response => response.json())
    .then(profile => {
      if (profile.level === level && profile.next_level_xp === null) showProgress(true);
    })
    .catch(() => {}); // 取得できない場合は曲線からの計算を維持

  const loot = document.createElement("div");
  // coins は別枠で表示する一番乗り分を含む。
  const coins = rewards.coins - (rewards.first_clear_bonus_coins ?? 0);
  if (coins > 0) line(loot, `+${coins} ${t("コイン")}`);
  for (const item of rewards.items ?? []) {
    line(loot, `${t(item.name)} ×${item.quantity}`);
  }
  summary.append(loot);
  if (Array.isArray(rewards.bonuses)) {
    const labels = new Map([
      ["daily_spots", "本日{ref}箇所クリアボーナス"],
      ["streak", "{ref}日連続クリアボーナス"],
      ["pref_conquest", "{ref}制覇ボーナス"],
      ["category_conquest", "{ref}制覇ボーナス"],
      ["no_hint_clear", "ノーヒントクリアボーナス"],
      ["first_try_clear", "一発クリアボーナス"],
    ]);
    for (const bonus of rewards.bonuses) {
      const label = labels.get(bonus?.code);
      if (!label) continue;
      const ref = bonus.ref;
      if (label.includes("{ref}") && !Number.isFinite(ref) && !(typeof ref === "string" && ref.trim())) continue;
      const parts = [];
      if (bonus.coins > 0) parts.push(`+${bonus.coins} ${t("コイン")}`);
      if (bonus.xp > 0) parts.push(`+${bonus.xp} XP`);
      for (const item of Array.isArray(bonus.items) ? bonus.items : []) {
        if (typeof item?.name === "string" && item.name.trim() && item.quantity > 0) {
          parts.push(`${t(item.name)} ×${item.quantity}`);
        }
      }
      if (parts.length) line(summary, t(label).replace("{ref}", () => ref) + " " + parts.join("／"));
    }
  }
  summary.hidden = false;

  if (data.level_up !== true) return;
  const dialog = document.getElementById("level-up");
  document.getElementById("level-up-title").textContent =
    t("レベルアップ！ Lv{level} になりました").replace("{level}", level);
  const details = document.getElementById("level-up-details");
  details.replaceChildren();
  const outfits = new Set([...(data.newly_unlocked ?? []), ...(rewards.avatars ?? [])]);
  if (outfits.size) {
    line(details, t("新しい衣装が解放されました"));
    // save_quiz_result は衣装コードのみ返す。db/init.sql のレベル・バッジ報酬に対応。
    const names = {
      lv3_explorer: "探検家の服", lv5_sailor: "港町の服", lv8_shrine: "神社の装い",
      lv12_castle: "城下町の装い", lv16_master: "旅の達人の装い",
      badge10: "バッジコレクター", badge30: "バッジ30の証", badge80: "バッジ80の証",
    };
    for (const code of outfits) line(details, t(names[code] ?? code));
  }
  details.append(loot.cloneNode(true));
  dialog.onclick = event => {
    if (event.target === dialog) dialog.close();
  };
  if (!dialog.open) dialog.showModal();
}

function renderSuccessfulSaveResult(saveResult) {
  const badgeMsgEl = document.getElementById("badge-result-msg");
  const spotTitle = canonicalSpotName;

  const serverResults = Array.isArray(saveResult.data?.results) ? saveResult.data.results : [];
  const correctCount = serverResults.filter((r) => r.is_correct === true).length;
  document.getElementById("score-text").textContent = `${quizzes.length} 問中 ${correctCount} 問正解！`;

  renderServerQuizResults(serverResults);

  const bonus = saveResult.data?.rewards?.first_clear_bonus_coins;
  const bonusEl = document.getElementById("first-clear-bonus");
  if (bonusEl && Number.isInteger(bonus) && bonus > 0) {
    bonusEl.textContent = `🏆 ${localizeQuizSpotName("一番乗りボーナス")} +${bonus} ${localizeQuizSpotName("コイン")}`;
    bonusEl.hidden = false;
  }

  const serverCleared = Boolean(saveResult.ok && saveResult.data && saveResult.data.is_cleared === true);

  if (serverCleared) {
    saveBadgeEarned(spotId, spotTitle);
  }

  if (badgeMsgEl) {
    badgeMsgEl.innerHTML = "";
    if (serverCleared) {
      renderBadgeAnimation(badgeMsgEl, badgeData, spotTitle);
    } else {
      badgeMsgEl.textContent = "今回はバッジ未獲得です。もう一度挑戦してみよう！";
    }
  }

  if (serverCleared) {
    playKankoreSound("badge");
  } else {
    playKankoreSound("fail");
  }
  if (saveResult.ok) renderQuizRewards(saveResult.data, correctCount);
  if (saveResult.data?.level_up === true) {
    playKankoreSound("levelUp", { delayMs: serverCleared ? 1950 : 600 });
  }
}

document.getElementById("next-btn").onclick = async () => {
  currentIndex++;
  if (currentIndex < quizzes.length) {
    showQuestion();
  } else {
    setQuizInterruptVisible(false);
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
      playKankoreSound("success");
      return;
    }

    const spotTitle = canonicalSpotName;

    // サーバー採点およびDBへの保存を実行
    const saveResult = await saveQuizResultToDb(spotId, answerRecords);

    if (!saveResult.ok) {
      showSaveFailure(saveResult);
      return;
    }

    renderSuccessfulSaveResult(saveResult);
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