const AVATAR_BASE_FRONT_IMAGE = "assets/avatar_parts/base_front.png";
const AVATAR_THUMB_CANVAS_WIDTH = 180;
const AVATAR_THUMB_CANVAS_HEIGHT = 240;
const AVATAR_TRANSPARENT_PIXEL =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const AVATAR_SLOT_DEFINITIONS = [
  { key: "tops", label: "トップス", nullable: false },
  { key: "bottoms", label: "ボトムス", nullable: false },
  { key: "shoes", label: "靴", nullable: false },
  { key: "hat", label: "帽子", nullable: true },
  { key: "accessory", label: "アクセサリー", nullable: true },
  { key: "hair", label: "髪型", nullable: false },
];
const AVATAR_LAYER_ORDER = ["bottoms", "shoes", "tops", "hair", "hat", "accessory"];
const AVATAR_LAYER_Z_INDEX = {
  base: 0,
  bottoms: 1,
  shoes: 2,
  tops: 3,
  hair: 4,
  hat: 5,
  accessory: 6,
};

const AVATAR_PAGE_PANEL_IDS = {
  avatar: "avatarSection",
  item: "itemSection",
  gacha: "gachaSection",
};

const avatarPageTabState = {
  activeTab: "avatar",
  ready: {
    avatar: false,
    item: false,
    gacha: false,
  },
  handlersInitialized: false,
};

const mypageAvatarState = {
  slots: {
    tops: [],
    bottoms: [],
    shoes: [],
    hat: [],
    accessory: [],
    hair: [],
  },
  appliedEquipped: {
    tops: null,
    bottoms: null,
    shoes: null,
    hat: null,
    accessory: null,
    hair: null,
  },
  previewEquipped: {
    tops: null,
    bottoms: null,
    shoes: null,
    hat: null,
    accessory: null,
    hair: null,
  },
  activeSlot: "tops",
  saving: false,
  handlersInitialized: false,
  thumbCache: new Map(),
  thumbPromises: new Map(),
  imagePromiseCache: new Map(),
};

const mypageItemState = {
  user: null,
  coinBalance: 0,
  items: [],
  activeEffects: [],
  busy: false,
  handlersInitialized: false,
};

const GACHA_COST_COIN = 100;
const mypageGachaState = {
  user: null,
  coinBalance: 0,
  drawing: false,
  ratesCache: null,
  handlersInitialized: false,
};

function playKankoreSound(name, options) {
  if (window.KankoreSound) {
    window.KankoreSound.play(name, options);
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function fetchAvatarCurrentUser() {
  try {
    const res = await fetch("/api/retarn.php", {
      credentials: "include",
      cache: "no-store",
    });
    const data = await res.json();
    if (data && data.isLinked && data.user) {
      return data.user;
    }
    return null;
  } catch (err) {
    console.error("ログイン状態の取得に失敗しました:", err);
    return null;
  }
}

function syncAvatarPagePanels() {
  const tabsEl = document.getElementById("avatarPageTabs");
  if (tabsEl) {
    const buttons = tabsEl.querySelectorAll("button[data-avatar-page-tab]");
    buttons.forEach((btn) => {
      const tabKey = btn.getAttribute("data-avatar-page-tab") || "";
      const isActive = tabKey === avatarPageTabState.activeTab;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
    });
  }

  Object.entries(AVATAR_PAGE_PANEL_IDS).forEach(([tabKey, sectionId]) => {
    const sectionEl = document.getElementById(sectionId);
    if (!sectionEl) return;
    const shouldShow = avatarPageTabState.activeTab === tabKey && avatarPageTabState.ready[tabKey];
    sectionEl.style.display = shouldShow ? "flex" : "none";
  });
}

function initAvatarPageTabs() {
  if (avatarPageTabState.handlersInitialized) return;
  avatarPageTabState.handlersInitialized = true;

  const tabsEl = document.getElementById("avatarPageTabs");
  if (!tabsEl) return;

  tabsEl.addEventListener("click", (event) => {
    const tabBtn = event.target.closest("button[data-avatar-page-tab]");
    if (!tabBtn) return;
    const nextTab = tabBtn.getAttribute("data-avatar-page-tab") || "";
    if (!Object.prototype.hasOwnProperty.call(AVATAR_PAGE_PANEL_IDS, nextTab)) return;
    if (avatarPageTabState.activeTab === nextTab) return;

    avatarPageTabState.activeTab = nextTab;
    syncAvatarPagePanels();
  });

  syncAvatarPagePanels();
}

function resolveMypageAvatarImageUrl(imagePath = "") {
  if (typeof imagePath === "string" && imagePath.trim() !== "") {
    return imagePath.trim().replace(/^\/+/, "");
  }
  return "";
}

function formatAvatarUnlockCondition(part) {
  const type = String(part?.unlock_type || "");
  const val = Number(part?.unlock_value || 0);
  if (type === "level") {
    return `Lv${val}で解放`;
  }
  if (type === "badge_count") {
    return `バッジ${val}個で解放`;
  }
  if (type === "gacha") {
    return "ガチャで入手";
  }
  if (type === "season") {
    return `${val}月限定`;
  }
  return "";
}

function showAvatarFeedback(message, isError) {
  playKankoreSound(isError ? "error" : "success");
  const feedbackEl = document.getElementById("avatarFeedback");
  if (!feedbackEl) return;
  feedbackEl.textContent = message;
  feedbackEl.classList.remove("is-success", "is-error");
  feedbackEl.classList.add(isError ? "is-error" : "is-success");
  feedbackEl.style.display = "block";
}

function hideAvatarFeedback() {
  const feedbackEl = document.getElementById("avatarFeedback");
  if (!feedbackEl) return;
  feedbackEl.style.display = "none";
  feedbackEl.textContent = "";
}

function loadMypageAvatarImage(src) {
  const resolved = resolveMypageAvatarImageUrl(src);
  if (!resolved) return Promise.resolve(null);
  if (mypageAvatarState.imagePromiseCache.has(resolved)) {
    return mypageAvatarState.imagePromiseCache.get(resolved);
  }
  const promise = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = resolved;
  });
  mypageAvatarState.imagePromiseCache.set(resolved, promise);
  return promise;
}

function composePartThumbnail(partImagePath) {
  const resolvedPart = resolveMypageAvatarImageUrl(partImagePath || "");
  const cacheKey = resolvedPart || "__base_only__";

  if (mypageAvatarState.thumbCache.has(cacheKey)) {
    return Promise.resolve(mypageAvatarState.thumbCache.get(cacheKey));
  }
  if (mypageAvatarState.thumbPromises.has(cacheKey)) {
    return mypageAvatarState.thumbPromises.get(cacheKey);
  }

  const srcs = resolvedPart
    ? [AVATAR_BASE_FRONT_IMAGE, resolvedPart]
    : [AVATAR_BASE_FRONT_IMAGE];

  const promise = Promise.all(srcs.map((s) => loadMypageAvatarImage(s)))
    .then((images) => {
      const canvas = document.createElement("canvas");
      canvas.width = AVATAR_THUMB_CANVAS_WIDTH;
      canvas.height = AVATAR_THUMB_CANVAS_HEIGHT;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        images.forEach((img) => {
          if (!img) return;
          try {
            ctx.drawImage(img, 0, 0, AVATAR_THUMB_CANVAS_WIDTH, AVATAR_THUMB_CANVAS_HEIGHT);
          } catch (_) {
            // 読み込み失敗画像はスキップ
          }
        });
      }
      const dataUrl = canvas.toDataURL("image/png");
      mypageAvatarState.thumbCache.set(cacheKey, dataUrl);
      mypageAvatarState.thumbPromises.delete(cacheKey);
      return dataUrl;
    })
    .catch(() => {
      mypageAvatarState.thumbPromises.delete(cacheKey);
      return AVATAR_TRANSPARENT_PIXEL;
    });

  mypageAvatarState.thumbPromises.set(cacheKey, promise);
  return promise;
}

function findPartBySlotAndCode(slotKey, code) {
  if (!code) return null;
  const list = Array.isArray(mypageAvatarState.slots?.[slotKey])
    ? mypageAvatarState.slots[slotKey]
    : [];
  return list.find((item) => item.code === code) || null;
}

function createAvatarLayerImgElement(src, slotKey) {
  const img = document.createElement("img");
  img.className = "avatar-layer-img";
  img.alt = "";
  img.src = src;
  if (slotKey) {
    img.dataset.layerSlot = slotKey;
    const zIndex = Object.prototype.hasOwnProperty.call(AVATAR_LAYER_Z_INDEX, slotKey)
      ? AVATAR_LAYER_Z_INDEX[slotKey]
      : 0;
    img.style.zIndex = String(zIndex);
  }
  img.addEventListener("error", () => {
    img.style.display = "none";
  });
  return img;
}

function renderSlotAwarePreviewStack(containerEl, equippedMap) {
  if (!containerEl) return;
  containerEl.innerHTML = "";
  containerEl.appendChild(createAvatarLayerImgElement(AVATAR_BASE_FRONT_IMAGE, "base"));

  AVATAR_LAYER_ORDER.forEach((slotKey) => {
    const code = equippedMap ? equippedMap[slotKey] : null;
    if (!code) return;
    const part = findPartBySlotAndCode(slotKey, code);
    const imgPath = resolveMypageAvatarImageUrl(part?.image_path || "");
    if (imgPath) {
      containerEl.appendChild(createAvatarLayerImgElement(imgPath, slotKey));
    }
  });
}

function updatePreviewSlotLayer(slotKey, code) {
  const containerEl = document.getElementById("avatarPreviewLayers");
  if (!containerEl) return;

  if (!containerEl.querySelector('img[data-layer-slot="base"]')) {
    renderSlotAwarePreviewStack(containerEl, mypageAvatarState.previewEquipped);
    return;
  }

  const existingEl = containerEl.querySelector(`img[data-layer-slot="${slotKey}"]`);
  const part = findPartBySlotAndCode(slotKey, code);
  const imgPath = resolveMypageAvatarImageUrl(part?.image_path || "");

  if (!imgPath) {
    if (existingEl) {
      existingEl.remove();
    }
    return;
  }

  if (existingEl) {
    existingEl.style.display = "";
    if (existingEl.getAttribute("src") !== imgPath) {
      existingEl.src = imgPath;
    }
    return;
  }

  const newImg = createAvatarLayerImgElement(imgPath, slotKey);
  const targetZ = AVATAR_LAYER_Z_INDEX[slotKey] ?? 0;
  const siblings = Array.from(containerEl.querySelectorAll("img[data-layer-slot]"));
  const insertBeforeEl = siblings.find((el) => {
    const siblingZ = AVATAR_LAYER_Z_INDEX[el.dataset.layerSlot] ?? 0;
    return siblingZ > targetZ;
  });

  if (insertBeforeEl) {
    containerEl.insertBefore(newImg, insertBeforeEl);
  } else {
    containerEl.appendChild(newImg);
  }
}

function hasPendingAvatarChanges() {
  return AVATAR_SLOT_DEFINITIONS.some(
    (slotDef) => (mypageAvatarState.previewEquipped[slotDef.key] ?? null) !== (mypageAvatarState.appliedEquipped[slotDef.key] ?? null)
  );
}

function renderAvatarSlotTabs() {
  const tabsEl = document.getElementById("avatarSlotTabs");
  if (!tabsEl) return;

  tabsEl.innerHTML = AVATAR_SLOT_DEFINITIONS.map((slotDef) => {
    const isActive = mypageAvatarState.activeSlot === slotDef.key;
    const isModified =
      (mypageAvatarState.previewEquipped[slotDef.key] ?? null) !==
      (mypageAvatarState.appliedEquipped[slotDef.key] ?? null);
    return `
      <button
        type="button"
        role="tab"
        class="avatar-slot-tab ${isActive ? "is-active" : ""}"
        data-avatar-slot-tab="${escapeHtml(slotDef.key)}"
        aria-selected="${isActive ? "true" : "false"}"
      >
        <span>${escapeHtml(slotDef.label)}</span>
        ${isModified ? '<span class="avatar-slot-dot" aria-hidden="true"></span>' : ""}
      </button>
    `;
  }).join("");
}

function updateAvatarPreviewSummaryAndButton() {
  const summaryEl = document.getElementById("avatarPreviewSummary");
  const applyBtn = document.getElementById("avatarApplyBtn");
  const activeSlotDef =
    AVATAR_SLOT_DEFINITIONS.find((s) => s.key === mypageAvatarState.activeSlot) ||
    AVATAR_SLOT_DEFINITIONS[0];

  if (summaryEl && activeSlotDef) {
    const previewCode = mypageAvatarState.previewEquipped[activeSlotDef.key] ?? null;
    const part = findPartBySlotAndCode(activeSlotDef.key, previewCode);
    const itemName = part ? part.name : "なし";
    summaryEl.textContent = `${activeSlotDef.label}：${itemName}`;
  }

  if (applyBtn) {
    const changed = hasPendingAvatarChanges();
    applyBtn.disabled = mypageAvatarState.saving || !changed;
    applyBtn.textContent = mypageAvatarState.saving ? "保存中…" : "決定";
  }
}

function hydrateAvatarGridThumbnails(gridEl) {
  if (!gridEl) return;
  const imgNodes = gridEl.querySelectorAll("img[data-thumb-src]");
  imgNodes.forEach((imgEl) => {
    const rawPath = imgEl.getAttribute("data-thumb-src") || "";
    const cacheKey = rawPath || "__base_only__";
    const cached = mypageAvatarState.thumbCache.get(cacheKey);
    if (cached) {
      imgEl.src = cached;
      return;
    }
    composePartThumbnail(rawPath || null).then((dataUrl) => {
      if (imgEl.isConnected) {
        imgEl.src = dataUrl;
      }
    });
  });
}

function renderAvatarGrid() {
  const gridEl = document.getElementById("avatarGrid");
  if (!gridEl) return;

  const activeSlotKey = mypageAvatarState.activeSlot;
  const slotDef =
    AVATAR_SLOT_DEFINITIONS.find((s) => s.key === activeSlotKey) ||
    AVATAR_SLOT_DEFINITIONS[0];
  const parts = Array.isArray(mypageAvatarState.slots?.[activeSlotKey])
    ? mypageAvatarState.slots[activeSlotKey]
    : [];
  const appliedCode = mypageAvatarState.appliedEquipped[activeSlotKey] ?? null;
  const previewCode = mypageAvatarState.previewEquipped[activeSlotKey] ?? null;

  const cardsHtml = [];

  if (slotDef.nullable) {
    const isAppliedNone = appliedCode === null;
    const isPreviewNone = previewCode === null;
    const cachedBaseThumb = mypageAvatarState.thumbCache.get("__base_only__") || AVATAR_TRANSPARENT_PIXEL;
    cardsHtml.push(`
      <button
        type="button"
        class="avatar-card is-unlocked ${isPreviewNone ? "is-selected" : ""}"
        data-part-slot="${escapeHtml(activeSlotKey)}"
        data-part-none="true"
        aria-pressed="${isPreviewNone ? "true" : "false"}"
      >
        ${isAppliedNone ? '<span class="avatar-equipped-badge">着用中</span>' : ""}
        <div class="avatar-card-thumb">
          <img
            class="avatar-card-img"
            src="${escapeHtml(cachedBaseThumb)}"
            data-thumb-src=""
            alt="なし"
          />
        </div>
        <span class="avatar-card-name">なし</span>
      </button>
    `);
  }

  parts.forEach((part) => {
    const isUnlocked = Boolean(part.unlocked);
    const isApplied = appliedCode === part.code;
    const isPreview = previewCode === part.code;
    const thumbPath = resolveMypageAvatarImageUrl(part.image_path || "");
    const cacheKey = thumbPath || "__base_only__";
    const cachedThumb = mypageAvatarState.thumbCache.get(cacheKey) || AVATAR_TRANSPARENT_PIXEL;

    if (isUnlocked) {
      cardsHtml.push(`
        <button
          type="button"
          class="avatar-card is-unlocked ${isPreview ? "is-selected" : ""}"
          data-part-slot="${escapeHtml(activeSlotKey)}"
          data-part-code="${escapeHtml(part.code)}"
          aria-pressed="${isPreview ? "true" : "false"}"
        >
          ${isApplied ? '<span class="avatar-equipped-badge">着用中</span>' : ""}
          <div class="avatar-card-thumb">
            <img
              class="avatar-card-img"
              src="${escapeHtml(cachedThumb)}"
              data-thumb-src="${escapeHtml(thumbPath)}"
              alt="${escapeHtml(part.name)}"
            />
          </div>
          <span class="avatar-card-name">${escapeHtml(part.name)}</span>
        </button>
      `);
    } else {
      const condText = formatAvatarUnlockCondition(part);
      cardsHtml.push(`
        <div class="avatar-card is-locked" aria-disabled="true">
          <div class="avatar-card-thumb">
            <img
              class="avatar-card-img is-locked-img"
              src="${escapeHtml(cachedThumb)}"
              data-thumb-src="${escapeHtml(thumbPath)}"
              alt="${escapeHtml(part.name)}"
            />
          </div>
          <span class="avatar-card-name">${escapeHtml(part.name)}</span>
          ${condText ? `<span class="avatar-unlock-cond">${escapeHtml(condText)}</span>` : ""}
        </div>
      `);
    }
  });

  gridEl.innerHTML = cardsHtml.join("");
  hydrateAvatarGridThumbnails(gridEl);
}

function renderAvatarSection(rebuildPreview = false) {
  if (rebuildPreview) {
    renderSlotAwarePreviewStack(
      document.getElementById("avatarPreviewLayers"),
      mypageAvatarState.previewEquipped
    );
  }
  renderAvatarSlotTabs();
  updateAvatarPreviewSummaryAndButton();
  renderAvatarGrid();
}

function initAvatarSectionHandlers() {
  if (mypageAvatarState.handlersInitialized) return;
  mypageAvatarState.handlersInitialized = true;

  const tabsEl = document.getElementById("avatarSlotTabs");
  const gridEl = document.getElementById("avatarGrid");
  const applyBtn = document.getElementById("avatarApplyBtn");

  if (tabsEl) {
    tabsEl.addEventListener("click", (event) => {
      const tabBtn = event.target.closest("button[data-avatar-slot-tab]");
      if (!tabBtn || mypageAvatarState.saving) return;
      const nextSlot = tabBtn.getAttribute("data-avatar-slot-tab") || "";
      if (!AVATAR_SLOT_DEFINITIONS.some((s) => s.key === nextSlot)) return;
      if (mypageAvatarState.activeSlot === nextSlot) return;

      mypageAvatarState.activeSlot = nextSlot;
      renderAvatarSection(false);
    });
  }

  if (gridEl) {
    gridEl.addEventListener("click", (event) => {
      if (event.target.closest(".avatar-card.is-locked")) {
        playKankoreSound("error");
        return;
      }
      const cardBtn = event.target.closest("button.avatar-card.is-unlocked");
      if (!cardBtn || mypageAvatarState.saving) return;

      const slotKey = cardBtn.getAttribute("data-part-slot") || mypageAvatarState.activeSlot;
      const slotDef = AVATAR_SLOT_DEFINITIONS.find((s) => s.key === slotKey);
      if (!slotDef) return;

      const isNone = cardBtn.getAttribute("data-part-none") === "true";
      if (isNone) {
        if (!slotDef.nullable) return;
        if (mypageAvatarState.previewEquipped[slotKey] == null) return;
        mypageAvatarState.previewEquipped[slotKey] = null;
        updatePreviewSlotLayer(slotKey, null);
        hideAvatarFeedback();
        renderAvatarSection(false);
        playKankoreSound("avatarRemove");
        return;
      }

      const code = cardBtn.getAttribute("data-part-code") || "";
      const target = findPartBySlotAndCode(slotKey, code);
      if (!target || !target.unlocked) return;
      if (mypageAvatarState.previewEquipped[slotKey] === target.code) return;

      mypageAvatarState.previewEquipped[slotKey] = target.code;
      updatePreviewSlotLayer(slotKey, target.code);
      hideAvatarFeedback();
      renderAvatarSection(false);
      playKankoreSound("avatarSelect");
    });
  }

  if (applyBtn) {
    applyBtn.addEventListener("click", async () => {
      if (mypageAvatarState.saving || !hasPendingAvatarChanges()) return;

      mypageAvatarState.saving = true;
      hideAvatarFeedback();
      updateAvatarPreviewSummaryAndButton();

      let failedCount = 0;
      let firstErrorMessage = "";

      try {
        for (const slotDef of AVATAR_SLOT_DEFINITIONS) {
          const slotKey = slotDef.key;
          const desiredCode = mypageAvatarState.previewEquipped[slotKey] ?? null;

          try {
            const res = await fetch("api/avatar/select.php", {
              method: "POST",
              credentials: "include",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                slot: slotKey,
                code: desiredCode,
              }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || data.status !== "success" || !data.equipped) {
              failedCount += 1;
              if (!firstErrorMessage) {
                firstErrorMessage = data.message || `${slotDef.label}の保存に失敗しました`;
              }
              continue;
            }

            const confirmedCode = Object.prototype.hasOwnProperty.call(data.equipped, slotKey)
              ? data.equipped[slotKey]
              : desiredCode;
            mypageAvatarState.appliedEquipped[slotKey] = confirmedCode ?? null;
            if (Array.isArray(mypageAvatarState.slots[slotKey])) {
              mypageAvatarState.slots[slotKey] = mypageAvatarState.slots[slotKey].map((item) => ({
                ...item,
                equipped: item.code === (confirmedCode ?? null),
              }));
            }
          } catch (err) {
            console.error(`アバター変更エラー (${slotKey}):`, err);
            failedCount += 1;
            if (!firstErrorMessage) {
              firstErrorMessage = "通信エラーにより一部の装備を保存できませんでした";
            }
          }
        }

        if (failedCount > 0) {
          showAvatarFeedback(firstErrorMessage || "一部の装備の保存に失敗しました", true);
        } else {
          mypageAvatarState.previewEquipped = { ...mypageAvatarState.appliedEquipped };
          showAvatarFeedback("着せ替えを保存しました", false);
        }
      } finally {
        mypageAvatarState.saving = false;
        renderAvatarSection(false);
      }
    });
  }
}

async function loadAvatarList(currentUser = null) {
  const sectionEl = document.getElementById("avatarSection");
  if (!sectionEl) return;

  if (!currentUser) {
    avatarPageTabState.ready.avatar = false;
    syncAvatarPagePanels();
    return;
  }

  try {
    const res = await fetch("api/avatar/list.php", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.status !== "success" || !data.logged_in || !data.slots || typeof data.slots !== "object") {
      avatarPageTabState.ready.avatar = false;
      syncAvatarPagePanels();
      return;
    }

    const nextSlots = {};
    const nextEquipped = {};
    AVATAR_SLOT_DEFINITIONS.forEach((slotDef) => {
      const list = Array.isArray(data.slots[slotDef.key]) ? data.slots[slotDef.key] : [];
      nextSlots[slotDef.key] = list;
      const eq = data.equipped && Object.prototype.hasOwnProperty.call(data.equipped, slotDef.key)
        ? data.equipped[slotDef.key]
        : null;
      nextEquipped[slotDef.key] = eq ?? null;
    });

    mypageAvatarState.slots = nextSlots;
    mypageAvatarState.appliedEquipped = { ...nextEquipped };
    mypageAvatarState.previewEquipped = { ...nextEquipped };

    avatarPageTabState.ready.avatar = true;
    syncAvatarPagePanels();
    initAvatarSectionHandlers();
    renderAvatarSection(true);
  } catch (err) {
    console.warn("アバター一覧取得スキップ:", err);
    avatarPageTabState.ready.avatar = false;
    syncAvatarPagePanels();
  }
}

function formatMypageItemRemainingMinutes(remainingSec) {
  return Math.max(1, Math.ceil(Math.max(0, Number(remainingSec || 0)) / 60));
}

function showItemFeedback(message, isError) {
  playKankoreSound(isError ? "error" : "success");
  const feedbackEl = document.getElementById("itemFeedback");
  if (!feedbackEl) return;
  feedbackEl.textContent = message;
  feedbackEl.classList.remove("is-success", "is-error");
  feedbackEl.classList.add(isError ? "is-error" : "is-success");
  feedbackEl.style.display = "block";
}

function hideItemFeedback() {
  const feedbackEl = document.getElementById("itemFeedback");
  if (!feedbackEl) return;
  feedbackEl.style.display = "none";
  feedbackEl.textContent = "";
}

function getMatchedItemEffects(item) {
  const effects = Array.isArray(mypageItemState.activeEffects) ? mypageItemState.activeEffects : [];
  if (!item) return [];
  return effects.filter((ef) => {
    if (!ef || ef.item_code !== item.code) return false;
    if (Number(ef.remaining_sec || 0) <= 0) return false;
    if (item.code === "xp_boost") {
      return ef.spot_id === null || ef.spot_id === undefined;
    }
    return true;
  });
}

// アイテムごとの使い方・使用場所（Issue #373）。実在する使用導線にのみ案内する。
const ITEM_USAGE_GUIDE = {
  xp_boost: "使い方：この画面の「使う」ボタンから使います（30分間、獲得XPが1.5倍）",
  range_ticket: "使い方：マップでスポットの詳細を開き、挑戦範囲の外にいるときに使います（30分間、挑戦範囲が200mに拡大）",
  hint_ticket: "使い方：クイズ画面で使います（不正解の選択肢を1つ消します）",
  peek_ticket: "使い方：スポットから離れているとき、クイズ画面の案内から使います（30分間、現地に行かなくてもクイズをおためし閲覧できます）",
};

function renderItemSection() {
  const listEl = document.getElementById("itemList");
  const exchangeEl = document.getElementById("exchangeArea");
  if (!listEl || !exchangeEl) return;

  const balanceEl = document.getElementById("itemCoinBalance");
  if (balanceEl) {
    balanceEl.textContent = `${Math.max(0, Number(mypageItemState.coinBalance || 0)).toLocaleString("ja-JP")} コイン`;
  }

  const items = Array.isArray(mypageItemState.items) ? mypageItemState.items : [];

  listEl.innerHTML = items.map((item) => {
    const qty = Math.max(0, Number(item.quantity || 0));
    const matchedEffects = getMatchedItemEffects(item);
    const isEffectActive = matchedEffects.length > 0;
    const maxRemainingSec = isEffectActive
      ? Math.max(...matchedEffects.map((ef) => Number(ef.remaining_sec || 0)))
      : 0;
    const activeBadgeHtml = isEffectActive
      ? `<span class="item-active-badge">効果中（残り約${formatMypageItemRemainingMinutes(maxRemainingSec)}分）</span>`
      : "";

    let actionBtnHtml = "";
    if (item.code === "xp_boost") {
      const btnDisabled = mypageItemState.busy || qty <= 0 || isEffectActive;
      const btnLabel = isEffectActive ? "効果中" : "使う";
      actionBtnHtml = `<button type="button" class="item-use-btn" data-use-item="xp_boost" ${btnDisabled ? "disabled" : ""}>${escapeHtml(btnLabel)}</button>`;
    }

    return `
      <div class="item-row">
        <div class="item-row-info">
          <div class="item-row-header">
            <span class="item-name">${escapeHtml(item.name || item.code)}</span>
            ${activeBadgeHtml}
          </div>
          <div class="item-desc">${escapeHtml(item.description || "")}</div>
          ${ITEM_USAGE_GUIDE[item.code] ? `<div class="item-desc item-usage">${escapeHtml(ITEM_USAGE_GUIDE[item.code])}</div>` : ""}
        </div>
        <div class="item-row-right">
          <span class="item-qty">×${qty}</span>
          ${actionBtnHtml}
        </div>
      </div>
    `;
  }).join("");

  const exchangeableItems = items.filter((item) => item.coin_price !== null && item.coin_price !== undefined);
  exchangeEl.innerHTML = exchangeableItems.map((item) => {
    const price = Math.max(0, Number(item.coin_price || 0));
    const qty = Math.max(0, Number(item.quantity || 0));
    const maxHold = Math.max(0, Number(item.max_hold || 0));
    const isAtLimit = maxHold > 0 && qty >= maxHold;
    const isAffordable = mypageItemState.coinBalance >= price;
    const btnDisabled = mypageItemState.busy || !isAffordable || isAtLimit;
    const shortageNote = isAtLimit
      ? "所持上限に達しています"
      : !isAffordable
        ? `あと ${(price - mypageItemState.coinBalance).toLocaleString("ja-JP")} コインで交換できます`
        : "";

    return `
      <div class="exchange-card">
        <div class="exchange-info">
          <div class="item-name">${escapeHtml(item.name || item.code)}</div>
          <div class="exchange-meta">
            <span class="exchange-price">${price.toLocaleString("ja-JP")} コイン</span>
            <span>所持：×${qty}${maxHold > 0 ? ` / ${maxHold}` : ""}</span>
            ${shortageNote ? `<span class="exchange-shortage">${escapeHtml(shortageNote)}</span>` : ""}
          </div>
        </div>
        <button
          type="button"
          class="item-exchange-btn"
          data-exchange-item="${escapeHtml(item.code)}"
          ${btnDisabled ? "disabled" : ""}
        >交換する</button>
      </div>
    `;
  }).join("");
}

function initItemSectionHandlers() {
  if (mypageItemState.handlersInitialized) return;
  mypageItemState.handlersInitialized = true;

  const listEl = document.getElementById("itemList");
  const exchangeEl = document.getElementById("exchangeArea");

  if (listEl) {
    listEl.addEventListener("click", async (event) => {
      const useBtn = event.target.closest('button[data-use-item="xp_boost"]');
      if (!useBtn || useBtn.disabled || mypageItemState.busy) return;

      const ok = confirm("XPブーストを使います。30分間、獲得XPが1.5倍になります。よろしいですか？");
      if (!ok) return;

      mypageItemState.busy = true;
      hideItemFeedback();
      renderItemSection();

      try {
        const res = await fetch("api/items/use.php", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_code: "xp_boost" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.status !== "success") {
          showItemFeedback(data.message || "アイテムの使用に失敗しました", true);
          return;
        }

        await loadItemSection(mypageItemState.user);
        showItemFeedback("XPブーストを使用しました（30分間、獲得XPが1.5倍になります）", false);
      } catch (err) {
        console.error("XPブースト使用エラー:", err);
        showItemFeedback("通信エラーによりアイテムを使用できませんでした", true);
      } finally {
        mypageItemState.busy = false;
        renderItemSection();
      }
    });
  }

  if (exchangeEl) {
    exchangeEl.addEventListener("click", async (event) => {
      const exBtn = event.target.closest("button[data-exchange-item]");
      if (!exBtn || exBtn.disabled || mypageItemState.busy) return;

      const code = exBtn.getAttribute("data-exchange-item") || "";
      if (!code) return;
      const targetItem = mypageItemState.items.find((it) => it.code === code);
      const targetName = targetItem?.name || code;

      mypageItemState.busy = true;
      hideItemFeedback();
      renderItemSection();

      try {
        const res = await fetch("api/items/exchange.php", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_code: code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.status !== "success") {
          showItemFeedback(data.message || "アイテムの交換に失敗しました", true);
          return;
        }

        await loadItemSection(mypageItemState.user);
        showItemFeedback(`「${targetName}」を交換しました`, false);
      } catch (err) {
        console.error("アイテム交換エラー:", err);
        showItemFeedback("通信エラーによりアイテムを交換できませんでした", true);
      } finally {
        mypageItemState.busy = false;
        renderItemSection();
      }
    });
  }
}

async function loadItemSection(currentUser = null) {
  const sectionEl = document.getElementById("itemSection");
  if (!sectionEl) return;

  mypageItemState.user = currentUser || null;
  if (!currentUser) {
    avatarPageTabState.ready.item = false;
    syncAvatarPagePanels();
    return;
  }

  try {
    const res = await fetch("api/items/list.php", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.status !== "success" || !data.logged_in || !Array.isArray(data.items)) {
      avatarPageTabState.ready.item = false;
      syncAvatarPagePanels();
      return;
    }

    mypageItemState.coinBalance = Math.max(0, Number(data.coin_balance || 0));
    mypageItemState.items = data.items;
    mypageItemState.activeEffects = Array.isArray(data.active_effects) ? data.active_effects : [];

    syncGachaCoinBalance(mypageItemState.coinBalance);

    avatarPageTabState.ready.item = true;
    syncAvatarPagePanels();
    initItemSectionHandlers();
    renderItemSection();
  } catch (err) {
    console.warn("アイテム一覧取得スキップ:", err);
    avatarPageTabState.ready.item = false;
    syncAvatarPagePanels();
  }
}

function showGachaFeedback(message, isError) {
  playKankoreSound(isError ? "error" : "success");
  const feedbackEl = document.getElementById("gachaFeedback");
  if (!feedbackEl) return;
  feedbackEl.textContent = message;
  feedbackEl.classList.remove("is-success", "is-error");
  feedbackEl.classList.add(isError ? "is-error" : "is-success");
  feedbackEl.style.display = "block";
}

function hideGachaFeedback() {
  const feedbackEl = document.getElementById("gachaFeedback");
  if (!feedbackEl) return;
  feedbackEl.style.display = "none";
  feedbackEl.textContent = "";
}

function renderGachaSection() {
  const balanceEl = document.getElementById("gachaCoinBalance");
  const drawBtn = document.getElementById("gachaDrawBtn");
  const balance = Math.max(0, Number(mypageGachaState.coinBalance || 0));

  if (balanceEl) {
    balanceEl.textContent = `${balance.toLocaleString("ja-JP")} コイン`;
  }
  if (drawBtn) {
    drawBtn.disabled = mypageGachaState.drawing || balance < GACHA_COST_COIN;
    drawBtn.textContent = mypageGachaState.drawing
      ? "抽選中…"
      : balance < GACHA_COST_COIN
        ? `ガチャを引く（${GACHA_COST_COIN}コイン・あと ${(GACHA_COST_COIN - balance).toLocaleString("ja-JP")} コイン）`
        : `ガチャを引く（${GACHA_COST_COIN}コイン）`;
  }
}

function syncGachaCoinBalance(coinBalance) {
  mypageGachaState.coinBalance = Math.max(0, Number(coinBalance || 0));
  renderGachaSection();
}

function openGachaResultModal(result) {
  const modalEl = document.getElementById("gachaResultModal");
  const bodyEl = document.getElementById("gachaResultBody");
  if (!modalEl || !bodyEl || !result) return;

  const isAvatar = result.type === "avatar" || result.type === "avatar_part";
  const nameHtml = `<div class="gacha-result-name">${escapeHtml(result.name || result.code || "")}</div>`;
  const convertedCoin = Math.max(0, Number(result.converted_coin || 0));

  let mediaHtml = "";
  let qtyHtml = "";
  let noteHtml = "";

  if (isAvatar) {
    const imgUrl = resolveMypageAvatarImageUrl(result.image_path || "");
    if (imgUrl) {
      mediaHtml = `
        <div class="gacha-result-thumb">
          <img class="gacha-result-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(result.name || "")}" />
        </div>
      `;
    }
    if (result.duplicate === true) {
      noteHtml = `<p class="gacha-result-note">既に持っている衣装のため、${convertedCoin || 50}コインに変換されました</p>`;
    }
  } else {
    const qty = Math.max(1, Number(result.quantity || 1));
    qtyHtml = `<div class="gacha-result-qty">×${qty}</div>`;
    if (convertedCoin > 0) {
      noteHtml = `<p class="gacha-result-note">所持上限のため、${convertedCoin}コインに変換されました</p>`;
    }
  }

  bodyEl.innerHTML = `${mediaHtml}${nameHtml}${qtyHtml}${noteHtml}`;
  modalEl.style.display = "flex";
}

// 景品コードごとの演出動画（html/assets/gacha/ 配下）
const GACHA_VIDEO_BY_CODE = {
  hair_starlong: "assets/gacha/gacha_hair_starlong.mp4",
  hat_festival: "assets/gacha/gacha_hat_festival.mp4",
  hat_snow: "assets/gacha/gacha_hat_snow.mp4",
  acc_starmuffler: "assets/gacha/gacha_acc_starmuffler.mp4",
  range_ticket: "assets/gacha/gacha_range_ticket.mp4",
  xp_boost: "assets/gacha/gacha_xp_boost.mp4",
  hint_ticket: "assets/gacha/gacha_hint_ticket.mp4",
  peek_ticket: "assets/gacha/gacha_peek_ticket.mp4",
};

// 演出動画を再生し、終了・スキップ・再生エラーのいずれかで解決する。
// 動画が無い景品や再生できない環境では即座に解決し、結果表示を止めない。
function playGachaVideo(result) {
  const modalEl = document.getElementById("gachaVideoModal");
  const videoEl = document.getElementById("gachaVideo");
  const skipBtn = document.getElementById("gachaVideoSkipBtn");
  const playBtn = document.getElementById("gachaVideoPlayBtn");
  const errorEl = document.getElementById("gachaVideoError");
  const src = result ? GACHA_VIDEO_BY_CODE[result.code] : null;
  if (!modalEl || !videoEl || !src) {
    return Promise.resolve({ status: "none", muted: false });
  }

  return new Promise((resolve) => {
    let done = false;
    const finish = (status = "ended") => {
      if (done) return;
      done = true;
      const wasMuted = videoEl.muted;
      window.clearTimeout(timer);
      videoEl.removeEventListener("ended", onEnded);
      videoEl.removeEventListener("error", onError);
      if (skipBtn) skipBtn.removeEventListener("click", onSkip);
      if (playBtn) {
        playBtn.removeEventListener("click", onPlayClick);
        playBtn.style.display = "none";
      }
      if (errorEl) errorEl.style.display = "none";
      modalEl.removeEventListener("click", onBackdropClick);
      try { videoEl.pause(); } catch (e) { /* noop */ }
      videoEl.removeAttribute("src");
      videoEl.load();
      modalEl.style.display = "none";
      resolve({ status, muted: wasMuted });
    };
    const onEnded = () => finish("ended");
    const onSkip = () => finish("skipped");
    const onPlayClick = () => {
      if (playBtn) playBtn.style.display = "none";
      if (errorEl) errorEl.style.display = "none";
      timer = window.setTimeout(() => finish("timeout"), 9000);
      videoEl.muted = false;
      const p = videoEl.play();
      if (p && typeof p.catch === "function") {
        p.catch((err) => showFallback(err && err.name ? err.name : "再生エラー"));
      }
    };
    // 読み込み・再生に失敗しても結果へ飛ばさず、理由を表示して
    // タップ再生かスキップを選べるようにする（原因切り分け用）。
    // 以前は error イベントで即 finish していたため、タップ再生
    // ボタンが出る前に結果ポップアップへ進んでしまうことがあった。
    const showFallback = (reason) => {
      if (done) return;
      window.clearTimeout(timer);
      console.warn("[gacha video] 再生できませんでした:", result && result.code, src, reason);
      if (errorEl) {
        errorEl.textContent = "動画を再生できませんでした（" + reason + "）。ファイル: " + src;
        errorEl.style.display = "block";
      }
      if (playBtn) playBtn.style.display = "block";
      else finish("error");
    };
    const onError = () => showFallback("読み込みエラー");
    const onBackdropClick = (event) => {
      if (event.target === modalEl) finish("skipped");
    };
    // 動画が固まっても結果表示へ進めるよう上限を設ける（動画は約5.2秒）
    let timer = window.setTimeout(() => finish("timeout"), 9000);

    videoEl.addEventListener("ended", onEnded);
    videoEl.addEventListener("error", onError);
    if (skipBtn) skipBtn.addEventListener("click", onSkip);
    if (playBtn) playBtn.addEventListener("click", onPlayClick);
    modalEl.addEventListener("click", onBackdropClick);

    modalEl.style.display = "flex";
    videoEl.muted = false;
    videoEl.src = src;
    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        // 音声付き自動再生がブロックされたら、無音で再生し直す
        videoEl.muted = true;
        const retry = videoEl.play();
        if (retry && typeof retry.catch === "function") {
          retry.catch((err) => {
            // それでも再生できない場合は理由とタップ再生ボタンを出す
            showFallback(err && err.name ? err.name : "自動再生ブロック");
          });
        }
      });
    }
  });
}

function closeGachaResultModal() {
  const modalEl = document.getElementById("gachaResultModal");
  if (modalEl) modalEl.style.display = "none";
}

function renderGachaRatesTable(data) {
  const bodyEl = document.getElementById("gachaRatesBody");
  if (!bodyEl) return;

  const rates = Array.isArray(data?.rates) ? data.rates : [];
  const costCoin = Math.max(0, Number(data?.cost_coin ?? GACHA_COST_COIN));
  const rowsHtml = rates.map((row) => `
    <tr>
      <td>${escapeHtml(row.name || row.code || "")}</td>
      <td class="gacha-rates-num">×${Math.max(1, Number(row.quantity || 1))}</td>
      <td class="gacha-rates-num">${Number(row.rate_percent || 0)}%</td>
    </tr>
  `).join("");

  bodyEl.innerHTML = `
    <p class="gacha-rates-cost">1回 ${costCoin.toLocaleString("ja-JP")}コイン</p>
    <table class="gacha-rates-table">
      <thead>
        <tr>
          <th>対象</th>
          <th class="gacha-rates-num">個数</th>
          <th class="gacha-rates-num">率</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  `;
}

async function openGachaRatesModal() {
  const modalEl = document.getElementById("gachaRatesModal");
  const bodyEl = document.getElementById("gachaRatesBody");
  if (!modalEl || !bodyEl) return;

  modalEl.style.display = "flex";

  if (mypageGachaState.ratesCache) {
    renderGachaRatesTable(mypageGachaState.ratesCache);
    return;
  }

  bodyEl.innerHTML = `<div class="gacha-rates-loading">読み込み中…</div>`;

  try {
    const res = await fetch("api/gacha/rates.php", {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.status !== "success" || !Array.isArray(data.rates)) {
      throw new Error("Invalid rates response");
    }
    mypageGachaState.ratesCache = data;
    renderGachaRatesTable(data);
  } catch (err) {
    console.error("提供割合の取得エラー:", err);
    playKankoreSound("error");
    bodyEl.innerHTML = `<div class="gacha-rates-error">提供割合の取得に失敗しました</div>`;
  }
}

function closeGachaRatesModal() {
  const modalEl = document.getElementById("gachaRatesModal");
  if (modalEl) modalEl.style.display = "none";
}

function initGachaSectionHandlers() {
  if (mypageGachaState.handlersInitialized) return;
  mypageGachaState.handlersInitialized = true;

  const drawBtn = document.getElementById("gachaDrawBtn");
  const ratesBtn = document.getElementById("gachaRatesBtn");
  const resultModal = document.getElementById("gachaResultModal");
  const resultCloseBtn = document.getElementById("gachaResultCloseBtn");
  const ratesModal = document.getElementById("gachaRatesModal");
  const ratesCloseBtn = document.getElementById("gachaRatesCloseBtn");

  if (drawBtn) {
    drawBtn.addEventListener("click", async () => {
      if (mypageGachaState.drawing || mypageGachaState.coinBalance < GACHA_COST_COIN) return;

      mypageGachaState.drawing = true;
      hideGachaFeedback();
      renderGachaSection();

      try {
        const res = await fetch("api/gacha/draw.php", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.status !== "success" || !data.result) {
          showGachaFeedback(data.message || "ガチャの実行に失敗しました", true);
          return;
        }

        syncGachaCoinBalance(data.coin_balance ?? 0);

        const refreshTasks = [
          loadItemSection(mypageGachaState.user),
        ];
        if ((data.result.type === "avatar" || data.result.type === "avatar_part") && !data.result.duplicate) {
          refreshTasks.push(loadAvatarList(mypageGachaState.user));
        }
        await Promise.all(refreshTasks);

        const videoOutcome = await playGachaVideo(data.result);
        openGachaResultModal(data.result);

        const isAvatarResult =
          data.result.type === "avatar" || data.result.type === "avatar_part";
        const isNewAvatarResult = isAvatarResult && data.result.duplicate !== true;
        const convertedCoin = Math.max(0, Number(data.result.converted_coin || 0));
        if (convertedCoin > 0 || data.result.duplicate === true) {
          playKankoreSound("coin");
        } else if (
          isNewAvatarResult ||
          videoOutcome?.status !== "ended" ||
          videoOutcome?.muted
        ) {
          playKankoreSound("gacha");
        }
      } catch (err) {
        console.error("ガチャ実行エラー:", err);
        showGachaFeedback("通信エラーによりガチャを実行できませんでした", true);
      } finally {
        mypageGachaState.drawing = false;
        renderGachaSection();
      }
    });
  }

  if (ratesBtn) {
    ratesBtn.addEventListener("click", () => {
      openGachaRatesModal();
    });
  }

  if (resultCloseBtn) {
    resultCloseBtn.addEventListener("click", closeGachaResultModal);
  }
  if (resultModal) {
    resultModal.addEventListener("click", (event) => {
      if (event.target === resultModal) {
        closeGachaResultModal();
      }
    });
  }

  if (ratesCloseBtn) {
    ratesCloseBtn.addEventListener("click", closeGachaRatesModal);
  }
  // Esc / 背景タップでの閉じる操作は共通モーダル基盤へ統一 (Issue #406)
  if (window.KankoreModal) {
    if (ratesModal) {
      window.KankoreModal.registerModal(ratesModal, { onClose: closeGachaRatesModal });
    }
    if (resultModal) {
      // 結果モーダルは表示側で独自の背景クリック処理も持つため Esc のみ共通化する
      window.KankoreModal.registerModal(resultModal, {
        onClose: closeGachaResultModal,
        closeOnBackdrop: false,
      });
    }
  } else {
    if (ratesModal) {
      ratesModal.addEventListener("click", (event) => {
        if (event.target === ratesModal) {
          closeGachaRatesModal();
        }
      });
    }
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      closeGachaResultModal();
      closeGachaRatesModal();
    });
  }
}

function initGachaSection(currentUser = null) {
  const sectionEl = document.getElementById("gachaSection");
  if (!sectionEl) return;

  mypageGachaState.user = currentUser || null;
  if (!currentUser) {
    avatarPageTabState.ready.gacha = false;
    syncAvatarPagePanels();
    return;
  }

  avatarPageTabState.ready.gacha = true;
  syncAvatarPagePanels();
  initGachaSectionHandlers();
  renderGachaSection();
}

window.addEventListener("DOMContentLoaded", async () => {
  // 初期読み込み表示（#pageLoading）は、初期データの取得が終わるまで出し続け、
  // 成否にかかわらず最後に必ず隠す（Issue #271、マイページと同じ方式）
  const hidePageLoading = () => {
    const el = document.getElementById("pageLoading");
    if (el) el.style.display = "none";
  };

  try {
    initAvatarPageTabs();
    const user = await fetchAvatarCurrentUser();
    initGachaSection(user);
    await Promise.allSettled([loadAvatarList(user), loadItemSection(user)]);
  } finally {
    hidePageLoading();
  }
});
