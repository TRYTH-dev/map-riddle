(function () {
  'use strict';

  const DEFAULT_LAT = 34.69;
  const DEFAULT_LNG = 135.19;
  const DEFAULT_ZOOM = 13;
  const BADGE_SIZE = 512;
  const BADGE_MAX_BYTES = 204800;

  const UNSET_BADGE_KEYS = [
    'name',
    'category',
    'prefecture',
    'city',
    'description',
    'q1-question',
    'q1-choice-1',
    'q1-choice-2',
    'q1-choice-3',
    'q1-choice-4',
    'q1-correct',
    'q1-explanation',
    'q1-source-url',
    'q2-question',
    'q2-choice-1',
    'q2-choice-2',
    'q2-choice-3',
    'q2-choice-4',
    'q2-correct',
    'q2-explanation',
    'q2-source-url',
  ];

  const ACCENT_PALETTE = [
    '#b91c1c', // 歴史・朱
    '#0f766e', // 自然・深緑
    '#1d4ed8', // 海・港
    '#b45309', // グルメ・琥珀
    '#6d28d9', // 文化・紫
    '#0369a1', // 展望・空
  ];

  // DOM 要素
  const headerBackBtn = document.getElementById('header-back-btn');
  const tabCreate = document.getElementById('tab-create');
  const tabList = document.getElementById('tab-list');

  const viewForm = document.getElementById('view-form');
  const viewConfirm = document.getElementById('view-confirm');
  const viewSuccess = document.getElementById('view-success');
  const viewList = document.getElementById('view-list');
  const viewDelete = document.getElementById('view-delete');
  const form = document.getElementById('spot-admin-form');

  const editModeBanner = document.getElementById('edit-mode-banner');
  const editModeSpotName = document.getElementById('edit-mode-spot-name');
  const editModeSpotId = document.getElementById('edit-mode-spot-id');
  const cancelEditBtn = document.getElementById('cancel-edit-btn');

  const inputName = document.getElementById('spot-name');
  const inputCategory = document.getElementById('spot-category');
  const inputPrefecture = document.getElementById('spot-prefecture');
  const inputCity = document.getElementById('spot-city');
  const inputLat = document.getElementById('spot-lat');
  const inputLng = document.getElementById('spot-lng');
  const inputDescription = document.getElementById('spot-description');

  const badgeCanvas = document.getElementById('badge-preview-canvas');
  const badgeUploadInput = document.getElementById('badge-upload-input');
  const badgeResetBtn = document.getElementById('badge-reset-btn');
  const badgeModeLabel = document.getElementById('badge-mode-label');
  const badgeCreateNote = document.getElementById('badge-create-note');
  const badgeEditNote = document.getElementById('badge-edit-note');
  const formErrorSummary = document.getElementById('form-error-summary');

  const confirmHeading = document.getElementById('confirm-heading');
  const confirmSubtitle = document.getElementById('confirm-subtitle');
  const confirmBadgeCaption = document.getElementById('confirm-badge-caption');
  const confirmName = document.getElementById('confirm-name');
  const confirmCategory = document.getElementById('confirm-category');
  const confirmLocation = document.getElementById('confirm-location');
  const confirmCoords = document.getElementById('confirm-coords');
  const confirmDescription = document.getElementById('confirm-description');
  const confirmBadgeImg = document.getElementById('confirm-badge-img');
  const confirmQuizzes = document.getElementById('confirm-quizzes');
  const confirmErrorBox = document.getElementById('confirm-error-box');
  const confirmErrorMessage = document.getElementById('confirm-error-message');
  const confirmErrorList = document.getElementById('confirm-error-list');
  const backToFormBtn = document.getElementById('back-to-form-btn');
  const submitSpotBtn = document.getElementById('submit-spot-btn');

  const successHeading = document.getElementById('success-heading');
  const successSubtitle = document.getElementById('success-subtitle');
  const successBadgeImg = document.getElementById('success-badge-img');
  const successSpotId = document.getElementById('success-spot-id');
  const successSpotName = document.getElementById('success-spot-name');
  const addAnotherBtn = document.getElementById('add-another-btn');
  const successToListBtn = document.getElementById('success-to-list-btn');

  const listCountBadge = document.getElementById('list-count-badge');
  const reloadListBtn = document.getElementById('reload-list-btn');
  const listErrorBox = document.getElementById('list-error-box');
  const listLoading = document.getElementById('list-loading');
  const listEmpty = document.getElementById('list-empty');
  const spotListContainer = document.getElementById('spot-list-container');

  const deleteConfirmPanel = document.getElementById('delete-confirm-panel');
  const deleteResultPanel = document.getElementById('delete-result-panel');
  const deleteSpotName = document.getElementById('delete-spot-name');
  const deleteSpotId = document.getElementById('delete-spot-id');
  const deleteSpotLocation = document.getElementById('delete-spot-location');
  const deleteImpactQuizzes = document.getElementById('delete-impact-quizzes');
  const deleteImpactBadgeUsers = document.getElementById('delete-impact-badge-users');
  const deleteImpactQuizLogs = document.getElementById('delete-impact-quiz-logs');
  const deleteExpectedName = document.getElementById('delete-expected-name');
  const deleteConfirmNameInput = document.getElementById('delete-confirm-name-input');
  const deleteErrorBox = document.getElementById('delete-error-box');
  const deleteCancelBtn = document.getElementById('delete-cancel-btn');
  const deleteExecuteBtn = document.getElementById('delete-execute-btn');
  const deleteDoneName = document.getElementById('delete-done-name');
  const deleteDoneQuizzes = document.getElementById('delete-done-quizzes');
  const deleteDoneBadgeUsers = document.getElementById('delete-done-badge-users');
  const deleteDoneQuizLogs = document.getElementById('delete-done-quiz-logs');
  const deleteDoneBackBtn = document.getElementById('delete-done-back-btn');

  let pickerMap = null;
  let pickerMarker = null;
  let confirmMap = null;
  let confirmMarker = null;
  let uploadedBadgeImage = null;
  let existingBadgeImage = null;
  let validatedPayload = null;

  // モード・編集・削除状態
  let mode = 'create'; // 'create' | 'edit'
  let editingSpotId = null;
  let editingSpotName = '';
  let editingBadgeUrl = '';
  let originalFieldValues = {};
  let originalQuizExists = { 1: false, 2: false };
  let badgeState = 'template'; // 'template' | 'uploaded' | 'existing'
  let badgeDirty = true;
  let deleteTarget = null;
  let isListLoading = false;

  // 戻るボタン
  if (headerBackBtn) {
    headerBackBtn.addEventListener('click', function () {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = 'map.html';
      }
    });
  }

  // Leaflet ピッカー初期化
  function initPickerMap() {
    if (typeof L === 'undefined') {
      return;
    }

    pickerMap = L.map('picker-map', {
      center: [DEFAULT_LAT, DEFAULT_LNG],
      zoom: DEFAULT_ZOOM,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(pickerMap);

    pickerMarker = L.marker([DEFAULT_LAT, DEFAULT_LNG], {
      draggable: true,
    }).addTo(pickerMap);

    pickerMap.on('click', function (ev) {
      const lat = ev.latlng.lat;
      const lng = ev.latlng.lng;
      pickerMarker.setLatLng([lat, lng]);
      syncLatLngInputs(lat, lng);
    });

    pickerMarker.on('dragend', function () {
      const pos = pickerMarker.getLatLng();
      syncLatLngInputs(pos.lat, pos.lng);
    });
  }

  let prefCitySeq = 0;

  async function reverseGeocodePrefCity(lat, lng) {
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=ja`);
      if (!response.ok) {
        return null;
      }
      const data = await response.json();
      const address = data.address;
      if (!address) {
        return null;
      }
      const base = address.city || address.town || address.village || '';
      const ward = address.city_district || '';
      const city = ward && !base.endsWith(ward) ? base + ward : base;
      return { prefecture: address.state || '', city: city };
    } catch (e) {
      return null;
    }
  }

  function syncLatLngInputs(lat, lng) {
    inputLat.value = lat.toFixed(7);
    inputLng.value = lng.toFixed(7);
    clearFieldError(inputLat, 'err-latitude');
    clearFieldError(inputLng, 'err-longitude');
    const seq = ++prefCitySeq;
    reverseGeocodePrefCity(lat, lng).then(function (result) {
      if (!result || seq !== prefCitySeq) {
        return;
      }
      if (result.prefecture && Array.from(inputPrefecture.options).some(o => o.value === result.prefecture)) {
        inputPrefecture.value = result.prefecture;
        clearFieldError(inputPrefecture, 'err-prefecture');
      }
      if (result.city) {
        inputCity.value = result.city;
        clearFieldError(inputCity, 'err-city');
      }
    });
  }

  function syncMarkerFromInputs() {
    if (!pickerMap || !pickerMarker) {
      return;
    }
    const lat = Number(inputLat.value);
    const lng = Number(inputLng.value);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      pickerMarker.setLatLng([lat, lng]);
      pickerMap.panTo([lat, lng]);
    }
  }

  inputLat.addEventListener('input', syncMarkerFromInputs);
  inputLng.addEventListener('input', syncMarkerFromInputs);

  // カテゴリ文字列から決定的なアクセントカラーを選択
  function pickAccentColor(categoryText) {
    const text = (categoryText || '').trim();
    if (!text) {
      return ACCENT_PALETTE[0];
    }
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const idx = (hash >>> 0) % ACCENT_PALETTE.length;
    return ACCENT_PALETTE[idx];
  }

  // スポット名を最大2行で折り返す
  function wrapSpotNameLines(ctx, text, maxWidth) {
    const clean = (text || '').trim() || 'SPOT';
    const chars = Array.from(clean);
    const lines = [];
    let current = '';

    for (let i = 0; i < chars.length; i++) {
      const next = current + chars[i];
      if (ctx.measureText(next).width > maxWidth && current.length > 0) {
        if (lines.length === 0) {
          lines.push(current);
          current = chars[i];
        } else {
          // 2行目が溢れる場合は末尾を省略記号にする
          while (current.length > 1 && ctx.measureText(current + '…').width > maxWidth) {
            current = current.slice(0, -1);
          }
          current += '…';
          break;
        }
      } else {
        current = next;
      }
    }
    if (current) {
      lines.push(current);
    }
    return lines.slice(0, 2);
  }

  function drawTemplateBadge() {
    if (!badgeCanvas) {
      return;
    }
    const ctx = badgeCanvas.getContext('2d');
    const size = BADGE_SIZE;
    const cx = size / 2;
    const cy = size / 2;
    const accent = pickAccentColor(inputCategory.value);

    ctx.clearRect(0, 0, size, size);

    // 外枠の生成り縁取り
    ctx.beginPath();
    ctx.arc(cx, cy, 244, 0, Math.PI * 2);
    ctx.fillStyle = '#f9f5eb';
    ctx.fill();

    // 濃紺の二重リング（外側）
    ctx.beginPath();
    ctx.arc(cx, cy, 232, 0, Math.PI * 2);
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#1b2a4a';
    ctx.stroke();

    // 濃紺の二重リング（内側）
    ctx.beginPath();
    ctx.arc(cx, cy, 214, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1b2a4a';
    ctx.stroke();

    // 内側の淡い生成り色の円
    ctx.beginPath();
    ctx.arc(cx, cy, 206, 0, Math.PI * 2);
    ctx.fillStyle = '#fcfaf2';
    ctx.fill();

    // 上部のアクセントアーク
    ctx.beginPath();
    ctx.arc(cx, cy, 190, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = accent;
    ctx.stroke();

    // 中央上寄りに地図ピン図形を描画
    const pinCenterX = cx;
    const pinTopY = 122;
    const pinRadius = 36;
    const pinTipY = 224;

    ctx.save();
    ctx.beginPath();
    ctx.arc(pinCenterX, pinTopY + pinRadius, pinRadius, Math.PI * 0.82, Math.PI * 0.18, false);
    ctx.quadraticCurveTo(pinCenterX + 18, pinTipY - 22, pinCenterX, pinTipY);
    ctx.quadraticCurveTo(pinCenterX - 18, pinTipY - 22, pinCenterX - pinRadius * Math.cos(Math.PI * 0.18), pinTopY + pinRadius + pinRadius * Math.sin(Math.PI * 0.18));
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1b2a4a';
    ctx.stroke();

    // ピン内側の穴
    ctx.beginPath();
    ctx.arc(pinCenterX, pinTopY + pinRadius, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#fcfaf2';
    ctx.fill();
    ctx.restore();

    // スポット名称（太字・中央寄せ・最大2行）
    const spotTitle = (inputName.value || '').trim() || '新規スポット';
    const maxTextWidth = 316;
    let fontSize = 36;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1b2a4a';

    while (fontSize > 24) {
      ctx.font = '800 ' + fontSize + 'px "Noto Sans JP", sans-serif';
      if (ctx.measureText(spotTitle).width <= maxTextWidth) {
        break;
      }
      fontSize -= 2;
    }
    ctx.font = '800 ' + fontSize + 'px "Noto Sans JP", sans-serif';
    const lines = wrapSpotNameLines(ctx, spotTitle, maxTextWidth);
    const lineHeight = fontSize * 1.28;
    const textStartY = lines.length === 1 ? 286 : 272;

    lines.forEach(function (line, idx) {
      ctx.fillText(line, cx, textStartY + idx * lineHeight);
    });

    // 下部の区切り線＋LANDMARK COLLECTION
    ctx.beginPath();
    ctx.moveTo(cx - 72, 354);
    ctx.lineTo(cx + 72, 354);
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.font = '700 17px "Plus Jakarta Sans", "Noto Sans JP", sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText('LANDMARK COLLECTION', cx, 384);
  }

  function drawUploadedBadge(img) {
    if (!badgeCanvas) {
      return;
    }
    const ctx = badgeCanvas.getContext('2d');
    const size = BADGE_SIZE;
    ctx.clearRect(0, 0, size, size);

    // cover 方式で中央正方形クロップして描画
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const side = Math.min(srcW, srcH);
    const sx = Math.floor((srcW - side) / 2);
    const sy = Math.floor((srcH - side) / 2);

    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
  }

  function clearBadgeCanvas() {
    if (!badgeCanvas) {
      return;
    }
    const ctx = badgeCanvas.getContext('2d');
    ctx.clearRect(0, 0, BADGE_SIZE, BADGE_SIZE);
  }

  function refreshBadgePreview() {
    if (badgeState === 'uploaded' && uploadedBadgeImage) {
      drawUploadedBadge(uploadedBadgeImage);
    } else if (badgeState === 'existing') {
      if (existingBadgeImage) {
        drawUploadedBadge(existingBadgeImage);
      } else {
        clearBadgeCanvas();
      }
    } else {
      drawTemplateBadge();
    }
  }

  inputName.addEventListener('input', function () {
    if (badgeState === 'template') {
      refreshBadgePreview();
    }
  });
  function refreshCategoryPreview() {
    if (badgeState === 'template') {
      refreshBadgePreview();
    }
  }
  inputCategory.addEventListener('input', refreshCategoryPreview);
  inputCategory.addEventListener('change', refreshCategoryPreview);

  badgeUploadInput.addEventListener('change', function () {
    clearFieldError(badgeUploadInput, 'err-badge');
    const file = badgeUploadInput.files && badgeUploadInput.files[0];
    if (!file) {
      return;
    }

    if (!file.type || file.type.indexOf('image/') !== 0) {
      showFieldError(badgeUploadInput, 'err-badge', '画像ファイルを選択してください。');
      badgeUploadInput.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = function (ev) {
      const img = new Image();
      img.onload = function () {
        uploadedBadgeImage = img;
        badgeState = 'uploaded';
        badgeDirty = true;
        badgeResetBtn.classList.remove('hidden');
        badgeModeLabel.textContent = 'アップロード画像（512×512 PNG へ変換）';
        refreshBadgePreview();
      };
      img.onerror = function () {
        showFieldError(badgeUploadInput, 'err-badge', '画像の読み込みに失敗しました。');
        badgeUploadInput.value = '';
      };
      img.src = ev.target.result;
    };
    reader.onerror = function () {
      showFieldError(badgeUploadInput, 'err-badge', 'ファイルの読み込みに失敗しました。');
    };
    reader.readAsDataURL(file);
  });

  badgeResetBtn.addEventListener('click', function () {
    uploadedBadgeImage = null;
    badgeUploadInput.value = '';
    badgeState = 'template';
    badgeDirty = true;
    badgeResetBtn.classList.add('hidden');
    badgeModeLabel.textContent = 'テンプレート自動描画（512×512 PNG）';
    clearFieldError(badgeUploadInput, 'err-badge');
    refreshBadgePreview();
  });

  // Canvas から PNG Blob を生成（200KB 超なら 384 -> 256 へ段階縮小）
  function canvasToPngBlob(canvas) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('PNG の生成に失敗しました。'));
        }
      }, 'image/png');
    });
  }

  async function exportBadgePngBlob() {
    let blob = await canvasToPngBlob(badgeCanvas);
    if (blob.size <= BADGE_MAX_BYTES) {
      return blob;
    }

    const sizes = [384, 256];
    for (let i = 0; i < sizes.length; i++) {
      const dim = sizes[i];
      const offscreen = document.createElement('canvas');
      offscreen.width = dim;
      offscreen.height = dim;
      const offCtx = offscreen.getContext('2d');
      offCtx.clearRect(0, 0, dim, dim);
      offCtx.drawImage(badgeCanvas, 0, 0, dim, dim);

      blob = await canvasToPngBlob(offscreen);
      if (blob.size <= BADGE_MAX_BYTES) {
        return blob;
      }
    }

    throw new Error('バッジ画像のファイルサイズを200KB以下に圧縮できませんでした。別の画像をお試しください。');
  }

  // バリデーションユーティリティ
  function showFieldError(inputEl, errorId, message) {
    if (inputEl) {
      inputEl.classList.add('input-error');
    }
    const errEl = document.getElementById(errorId);
    if (errEl) {
      errEl.textContent = message;
      errEl.classList.remove('hidden');
    }
  }

  function clearFieldError(inputEl, errorId) {
    if (inputEl) {
      inputEl.classList.remove('input-error');
    }
    const errEl = document.getElementById(errorId);
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
  }

  function clearAllErrors() {
    form.querySelectorAll('.input-error').forEach(function (el) {
      el.classList.remove('input-error');
    });
    form.querySelectorAll('.field-error').forEach(function (el) {
      el.textContent = '';
      el.classList.add('hidden');
    });
    formErrorSummary.textContent = '';
    formErrorSummary.classList.add('hidden');
  }

  function isOriginallyEmpty(fieldKey) {
    if (mode !== 'edit') {
      return false;
    }
    const quizMatch = /^q([12])-/.exec(fieldKey);
    if (quizMatch && !originalQuizExists[Number(quizMatch[1])]) {
      return false;
    }
    if (!Object.prototype.hasOwnProperty.call(originalFieldValues, fieldKey)) {
      return false;
    }
    const raw = originalFieldValues[fieldKey];
    return raw === null || raw === undefined || String(raw).trim() === '';
  }

  function hideAllUnsetBadges() {
    UNSET_BADGE_KEYS.forEach(function (key) {
      const el = document.getElementById('unset-' + key);
      if (el) {
        el.classList.add('hidden');
      }
    });
  }

  function updateUnsetBadges() {
    if (mode !== 'edit') {
      hideAllUnsetBadges();
      return;
    }
    UNSET_BADGE_KEYS.forEach(function (key) {
      const el = document.getElementById('unset-' + key);
      if (!el) {
        return;
      }
      if (isOriginallyEmpty(key)) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });
  }

  function isValidHttpUrl(value) {
    if (!value || value.length > 500) {
      return false;
    }
    if (value.indexOf('http://') !== 0 && value.indexOf('https://') !== 0) {
      return false;
    }
    try {
      const parsed = new URL(value);
      return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
    } catch (_) {
      return false;
    }
  }

  function validateForm() {
    clearAllErrors();
    let firstInvalidEl = null;
    let errorCount = 0;

    function recordError(el, errId, msg) {
      errorCount++;
      showFieldError(el, errId, msg);
      if (!firstInvalidEl && el) {
        firstInvalidEl = el;
      }
    }

    const name = inputName.value.trim();
    if (name === '') {
      if (!isOriginallyEmpty('name')) {
        recordError(inputName, 'err-name', 'スポット名称は1〜100文字で入力してください。');
      }
    } else if (Array.from(name).length > 100) {
      recordError(inputName, 'err-name', 'スポット名称は1〜100文字で入力してください。');
    }

    const category = inputCategory.value.trim();
    if (category === '') {
      if (!isOriginallyEmpty('category')) {
        recordError(inputCategory, 'err-category', 'カテゴリを選択してください。');
      }
    } else if (Array.from(category).length > 50) {
      recordError(inputCategory, 'err-category', 'カテゴリを選択してください。');
    }

    const prefecture = inputPrefecture.value.trim();
    if (prefecture === '') {
      if (!isOriginallyEmpty('prefecture')) {
        recordError(inputPrefecture, 'err-prefecture', '都道府県を選択してください。');
      }
    } else if (Array.from(prefecture).length > 20) {
      recordError(inputPrefecture, 'err-prefecture', '都道府県を選択してください。');
    }

    const city = inputCity.value.trim();
    if (city === '') {
      if (!isOriginallyEmpty('city')) {
        recordError(inputCity, 'err-city', '市区町村は1〜50文字で入力してください。');
      }
    } else if (Array.from(city).length > 50) {
      recordError(inputCity, 'err-city', '市区町村は1〜50文字で入力してください。');
    }

    const latRaw = inputLat.value.trim();
    const lat = Number(latRaw);
    if (latRaw === '' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
      recordError(inputLat, 'err-latitude', '緯度は -90〜90 の数値で入力してください。');
    }

    const lngRaw = inputLng.value.trim();
    const lng = Number(lngRaw);
    if (lngRaw === '' || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      recordError(inputLng, 'err-longitude', '経度は -180〜180 の数値で入力してください。');
    }

    const description = inputDescription.value.trim();
    if (description === '' && !isOriginallyEmpty('description')) {
      recordError(inputDescription, 'err-description', '紹介文を入力してください。');
    }

    const quizzes = [];
    for (let q = 1; q <= 2; q++) {
      const qInput = document.getElementById('q' + q + '-question');
      const qText = qInput.value.trim();
      if (qText === '' && !isOriginallyEmpty('q' + q + '-question')) {
        recordError(qInput, 'err-q' + q + '-question', '問題文を入力してください。');
      }

      const choices = {};
      for (let c = 1; c <= 4; c++) {
        const cInput = document.getElementById('q' + q + '-choice-' + c);
        const cVal = cInput.value.trim();
        if (cVal === '') {
          if (!isOriginallyEmpty('q' + q + '-choice-' + c)) {
            recordError(cInput, 'err-q' + q + '-choice-' + c, '選択肢' + c + 'は1〜255文字で入力してください。');
          }
        } else if (Array.from(cVal).length > 255) {
          recordError(cInput, 'err-q' + q + '-choice-' + c, '選択肢' + c + 'は1〜255文字で入力してください。');
        }
        choices['choice_' + c] = cVal;
      }

      const correctInput = document.getElementById('q' + q + '-correct');
      const correctRaw = correctInput.value.trim();
      let correctVal = null;
      if (correctRaw === '') {
        if (!isOriginallyEmpty('q' + q + '-correct')) {
          recordError(correctInput, 'err-q' + q + '-correct', '正解の選択肢番号（1〜4）を選択してください。');
        }
      } else {
        correctVal = Number(correctRaw);
        if (!Number.isInteger(correctVal) || correctVal < 1 || correctVal > 4) {
          recordError(correctInput, 'err-q' + q + '-correct', '正解の選択肢番号（1〜4）を選択してください。');
        }
      }

      const expInput = document.getElementById('q' + q + '-explanation');
      const expVal = expInput.value.trim();
      if (expVal === '' && !isOriginallyEmpty('q' + q + '-explanation')) {
        recordError(expInput, 'err-q' + q + '-explanation', '解説を入力してください。');
      }

      const urlInput = document.getElementById('q' + q + '-source-url');
      const urlVal = urlInput.value.trim();
      if (urlVal === '') {
        if (!isOriginallyEmpty('q' + q + '-source-url')) {
          recordError(urlInput, 'err-q' + q + '-source-url', 'http:// または https:// で始まる500文字以内の有効なURLを入力してください。');
        }
      } else if (!isValidHttpUrl(urlVal)) {
        recordError(urlInput, 'err-q' + q + '-source-url', 'http:// または https:// で始まる500文字以内の有効なURLを入力してください。');
      }

      quizzes.push({
        question_text: qText,
        choice_1: choices.choice_1,
        choice_2: choices.choice_2,
        choice_3: choices.choice_3,
        choice_4: choices.choice_4,
        correct_choice: correctVal,
        explanation: expVal,
        source_url: urlVal,
      });
    }

    if (errorCount > 0) {
      formErrorSummary.textContent = '入力内容に不備が ' + errorCount + ' 件あります。各欄のエラーメッセージを確認してください。';
      formErrorSummary.classList.remove('hidden');
      if (firstInvalidEl) {
        firstInvalidEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        firstInvalidEl.focus({ preventScroll: true });
      }
      return null;
    }

    return {
      name: name,
      category: category,
      prefecture: prefecture,
      city: city,
      latitude: lat.toFixed(7),
      longitude: lng.toFixed(7),
      latNum: lat,
      lngNum: lng,
      description: description,
      quizzes: quizzes,
    };
  }

  function renderConfirmQuizzes(quizzes) {
    confirmQuizzes.textContent = '';
    quizzes.forEach(function (q, idx) {
      const card = document.createElement('div');
      card.className = 'border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-2.5 text-sm';

      const title = document.createElement('h3');
      title.className = 'font-bold text-slate-900 border-b border-slate-200 pb-1.5';
      title.textContent = 'クイズ' + (idx + 1);
      card.appendChild(title);

      const qPara = document.createElement('p');
      qPara.className = 'text-slate-800 whitespace-pre-wrap break-words font-medium';
      qPara.textContent = q.question_text;
      card.appendChild(qPara);

      const list = document.createElement('ol');
      list.className = 'space-y-1 text-xs';
      for (let c = 1; c <= 4; c++) {
        const li = document.createElement('li');
        const isCorrect = q.correct_choice === c;
        li.className = isCorrect
          ? 'px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold'
          : 'px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700';
        li.textContent = c + '. ' + q['choice_' + c] + (isCorrect ? '（正解）' : '');
        list.appendChild(li);
      }
      card.appendChild(list);

      const expLabel = document.createElement('p');
      expLabel.className = 'text-xs font-semibold text-slate-600 pt-1';
      expLabel.textContent = '解説';
      card.appendChild(expLabel);

      const expBody = document.createElement('p');
      expBody.className = 'text-xs text-slate-700 whitespace-pre-wrap break-words';
      expBody.textContent = q.explanation;
      card.appendChild(expBody);

      const urlWrap = document.createElement('p');
      urlWrap.className = 'text-xs text-slate-600 break-all';
      if (q.source_url) {
        urlWrap.textContent = '出典: ';
        const anchor = document.createElement('a');
        anchor.href = q.source_url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.className = 'text-blue-700 underline hover:text-blue-900';
        anchor.textContent = q.source_url;
        urlWrap.appendChild(anchor);
      } else {
        urlWrap.textContent = '出典: 未設定';
      }
      card.appendChild(urlWrap);

      confirmQuizzes.appendChild(card);
    });
  }

  function showConfirmMap(lat, lng) {
    if (typeof L === 'undefined') {
      return;
    }
    if (!confirmMap) {
      confirmMap = L.map('confirm-map', {
        center: [lat, lng],
        zoom: 15,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(confirmMap);
      confirmMarker = L.marker([lat, lng]).addTo(confirmMap);
    } else {
      confirmMap.setView([lat, lng], 15);
      confirmMarker.setLatLng([lat, lng]);
    }
    window.setTimeout(function () {
      confirmMap.invalidateSize();
    }, 50);
  }

  function updateTabState(activeTab) {
    if (!tabCreate || !tabList) {
      return;
    }
    if (activeTab === 'list') {
      tabCreate.classList.remove('is-active');
      tabCreate.setAttribute('aria-pressed', 'false');
      tabList.classList.add('is-active');
      tabList.setAttribute('aria-pressed', 'true');
    } else {
      tabList.classList.remove('is-active');
      tabList.setAttribute('aria-pressed', 'false');
      tabCreate.classList.add('is-active');
      tabCreate.setAttribute('aria-pressed', 'true');
    }
  }

  function showView(target) {
    viewForm.classList.add('hidden');
    viewConfirm.classList.add('hidden');
    viewSuccess.classList.add('hidden');
    if (viewList) {
      viewList.classList.add('hidden');
    }
    if (viewDelete) {
      viewDelete.classList.add('hidden');
    }
    review.views.forEach(function (v) {
      v.classList.add('hidden');
    });

    target.classList.remove('hidden');

    if (target === viewList || target === viewDelete || review.views.indexOf(target) !== -1 || mode === 'edit') {
      updateTabState('list');
    } else {
      updateTabState('create');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function applyModeCopy() {
    if (mode === 'edit') {
      if (editModeBanner) {
        editModeBanner.classList.remove('hidden');
      }
      if (editModeSpotName) {
        editModeSpotName.textContent = editingSpotName;
      }
      if (editModeSpotId) {
        editModeSpotId.textContent = String(editingSpotId || '');
      }
      if (badgeCreateNote) {
        badgeCreateNote.classList.add('hidden');
      }
      if (badgeEditNote) {
        badgeEditNote.classList.remove('hidden');
      }
      if (confirmHeading) {
        confirmHeading.textContent = '更新内容の確認';
      }
      if (confirmSubtitle) {
        confirmSubtitle.textContent = '以下の内容でスポット・クイズ2問を更新します。';
      }
      if (confirmBadgeCaption) {
        confirmBadgeCaption.textContent = badgeDirty ? '更新後のバッジ' : '現在のバッジ（変更なし）';
      }
      submitSpotBtn.textContent = 'この内容で更新する';
      if (successHeading) {
        successHeading.textContent = 'スポットを更新しました';
      }
      if (successSubtitle) {
        successSubtitle.textContent = '変更内容がマップ・検索・スタンプ帳に反映されます。';
      }
      if (addAnotherBtn) {
        addAnotherBtn.classList.add('hidden');
      }
      if (successToListBtn) {
        successToListBtn.classList.remove('hidden');
      }
    } else {
      if (editModeBanner) {
        editModeBanner.classList.add('hidden');
      }
      if (badgeCreateNote) {
        badgeCreateNote.classList.remove('hidden');
      }
      if (badgeEditNote) {
        badgeEditNote.classList.add('hidden');
      }
      if (confirmHeading) {
        confirmHeading.textContent = '登録内容の確認';
      }
      if (confirmSubtitle) {
        confirmSubtitle.textContent = '以下の内容でスポット・クイズ2問・バッジを登録します。';
      }
      if (confirmBadgeCaption) {
        confirmBadgeCaption.textContent = '登録バッジ';
      }
      submitSpotBtn.textContent = 'この内容で登録する';
      if (successHeading) {
        successHeading.textContent = 'スポットを登録しました';
      }
      if (successSubtitle) {
        successSubtitle.textContent = 'マップ・検索・スタンプ帳に自動で反映されます。';
      }
      if (addAnotherBtn) {
        addAnotherBtn.classList.remove('hidden');
      }
      if (successToListBtn) {
        successToListBtn.classList.add('hidden');
      }
    }
  }

  function resetFormForCreate() {
    mode = 'create';
    editingSpotId = null;
    editingSpotName = '';
    editingBadgeUrl = '';
    originalFieldValues = {};
    originalQuizExists = { 1: false, 2: false };
    uploadedBadgeImage = null;
    existingBadgeImage = null;
    validatedPayload = null;
    badgeState = 'template';
    badgeDirty = true;

    form.reset();
    inputLat.value = DEFAULT_LAT.toFixed(7);
    inputLng.value = DEFAULT_LNG.toFixed(7);
    badgeUploadInput.value = '';
    badgeResetBtn.classList.add('hidden');
    badgeModeLabel.textContent = 'テンプレート自動描画（512×512 PNG）';
    clearAllErrors();
    hideConfirmError();
    hideAllUnsetBadges();
    applyModeCopy();

    if (pickerMarker && pickerMap) {
      pickerMarker.setLatLng([DEFAULT_LAT, DEFAULT_LNG]);
      pickerMap.setView([DEFAULT_LAT, DEFAULT_LNG], DEFAULT_ZOOM);
    }
    refreshBadgePreview();
  }

  function enterCreateMode() {
    resetFormForCreate();
    showView(viewForm);
    if (pickerMap) {
      window.setTimeout(function () {
        pickerMap.invalidateSize();
      }, 50);
    }
  }

  function hideConfirmError() {
    confirmErrorBox.classList.add('hidden');
    confirmErrorMessage.textContent = '';
    confirmErrorList.textContent = '';
    confirmErrorList.classList.add('hidden');
  }

  function showConfirmError(message, errors) {
    const fallbackMsg = mode === 'edit' ? '更新に失敗しました。' : '登録に失敗しました。';
    confirmErrorMessage.textContent = message || fallbackMsg;
    confirmErrorList.textContent = '';
    if (Array.isArray(errors) && errors.length > 0) {
      errors.forEach(function (err) {
        const li = document.createElement('li');
        li.textContent = String(err);
        confirmErrorList.appendChild(li);
      });
      confirmErrorList.classList.remove('hidden');
    } else {
      confirmErrorList.classList.add('hidden');
    }
    confirmErrorBox.classList.remove('hidden');
  }

  function hideListError() {
    if (!listErrorBox) {
      return;
    }
    listErrorBox.textContent = '';
    listErrorBox.classList.add('hidden');
  }

  function showListError(message) {
    if (!listErrorBox) {
      return;
    }
    listErrorBox.textContent = message || 'スポット一覧の読み込みに失敗しました。';
    listErrorBox.classList.remove('hidden');
  }

  function setSelectValueWithFallback(selectEl, value) {
    const targetVal = value || '';
    if (!targetVal) {
      selectEl.value = '';
      return;
    }
    let found = false;
    for (let i = 0; i < selectEl.options.length; i++) {
      if (selectEl.options[i].value === targetVal) {
        found = true;
        break;
      }
    }
    if (!found) {
      const opt = document.createElement('option');
      opt.value = targetVal;
      opt.textContent = targetVal;
      selectEl.appendChild(opt);
    }
    selectEl.value = targetVal;
  }

  function loadExistingBadgeToCanvas(badgeUrl) {
    existingBadgeImage = null;
    clearBadgeCanvas();

    if (!badgeUrl) {
      badgeModeLabel.textContent = '現在のバッジ画像（未設定）';
      return;
    }

    const cacheBustUrl = badgeUrl + (badgeUrl.indexOf('?') === -1 ? '?' : '&') + 't=' + Date.now();
    const img = new Image();
    img.onload = function () {
      if (mode !== 'edit' || badgeState !== 'existing') {
        return;
      }
      existingBadgeImage = img;
      badgeModeLabel.textContent = '現在のバッジ画像';
      refreshBadgePreview();
    };
    img.onerror = function () {
      if (mode !== 'edit' || badgeState !== 'existing') {
        return;
      }
      existingBadgeImage = null;
      clearBadgeCanvas();
      badgeModeLabel.textContent = '現在のバッジ画像（プレビュー読込不可）';
    };
    img.src = cacheBustUrl;
  }

  async function startEditSpot(spotId) {
    hideListError();

    try {
      const res = await fetch('api/admin/get_spot.php?id=' + encodeURIComponent(String(spotId)), {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });

      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        data = null;
      }

      if (!res.ok || !data || data.status !== 'ok' || !data.spot) {
        const msg = (data && data.message) ? data.message : 'スポット情報の取得に失敗しました（HTTP ' + res.status + '）。';
        showListError(msg);
        return;
      }

      const spot = data.spot;
      const quizzes = Array.isArray(data.quizzes) ? data.quizzes : [];

      mode = 'edit';
      editingSpotId = Number(spot.id);
      editingSpotName = String(spot.name || '');
      editingBadgeUrl = String(spot.badge_image_url || '');
      uploadedBadgeImage = null;
      validatedPayload = null;
      badgeState = 'existing';
      badgeDirty = false;

      clearAllErrors();
      hideConfirmError();
      badgeUploadInput.value = '';
      badgeResetBtn.classList.remove('hidden');
      badgeModeLabel.textContent = '現在のバッジ画像';

      inputName.value = String(spot.name ?? '');
      inputCategory.value = String(spot.category ?? '');
      setSelectValueWithFallback(inputPrefecture, String(spot.prefecture ?? ''));
      inputCity.value = String(spot.city ?? '');

      const lat = Number(spot.latitude);
      const lng = Number(spot.longitude);
      const validLat = Number.isFinite(lat) ? lat : DEFAULT_LAT;
      const validLng = Number.isFinite(lng) ? lng : DEFAULT_LNG;
      inputLat.value = validLat.toFixed(7);
      inputLng.value = validLng.toFixed(7);
      inputDescription.value = String(spot.description ?? '');

      originalFieldValues = {
        name: String(spot.name ?? ''),
        category: String(spot.category ?? ''),
        prefecture: String(spot.prefecture ?? ''),
        city: String(spot.city ?? ''),
        description: String(spot.description ?? ''),
      };
      originalQuizExists = { 1: false, 2: false };

      const quizByOrder = {};
      quizzes.forEach(function (q, idx) {
        const order = Number(q.question_order) || (idx + 1);
        if (!quizByOrder[order]) {
          quizByOrder[order] = q;
        }
      });

      for (let qNum = 1; qNum <= 2; qNum++) {
        const hasExistingRow = Boolean(quizByOrder[qNum]);
        originalQuizExists[qNum] = hasExistingRow;
        const item = quizByOrder[qNum] || quizzes[qNum - 1] || {};

        const qTextVal = String(item.question_text ?? '');
        document.getElementById('q' + qNum + '-question').value = qTextVal;
        originalFieldValues['q' + qNum + '-question'] = hasExistingRow ? qTextVal : '';

        for (let c = 1; c <= 4; c++) {
          const choiceVal = String(item['choice_' + c] ?? '');
          document.getElementById('q' + qNum + '-choice-' + c).value = choiceVal;
          originalFieldValues['q' + qNum + '-choice-' + c] = hasExistingRow ? choiceVal : '';
        }

        const correctVal = Number(item.correct_choice);
        const correctStr = (Number.isInteger(correctVal) && correctVal >= 1 && correctVal <= 4) ? String(correctVal) : '';
        document.getElementById('q' + qNum + '-correct').value = correctStr;
        originalFieldValues['q' + qNum + '-correct'] = hasExistingRow ? correctStr : '';

        const sourceUrlVal = String(item.source_url ?? '');
        document.getElementById('q' + qNum + '-source-url').value = sourceUrlVal;
        originalFieldValues['q' + qNum + '-source-url'] = hasExistingRow ? sourceUrlVal : '';

        const explanationVal = String(item.explanation ?? '');
        document.getElementById('q' + qNum + '-explanation').value = explanationVal;
        originalFieldValues['q' + qNum + '-explanation'] = hasExistingRow ? explanationVal : '';
      }

      updateUnsetBadges();

      if (pickerMarker && pickerMap) {
        pickerMarker.setLatLng([validLat, validLng]);
        pickerMap.setView([validLat, validLng], 15);
      }

      applyModeCopy();
      loadExistingBadgeToCanvas(editingBadgeUrl);
      showView(viewForm);
      if (pickerMap) {
        window.setTimeout(function () {
          pickerMap.invalidateSize();
        }, 50);
      }
    } catch (err) {
      showListError(err && err.message ? err.message : '通信エラーが発生しました。');
    }
  }

  function renderSpotList(spots) {
    if (!spotListContainer) {
      return;
    }
    spotListContainer.textContent = '';

    if (listCountBadge) {
      listCountBadge.textContent = String(spots.length) + '件';
    }

    if (spots.length === 0) {
      if (listEmpty) {
        listEmpty.classList.remove('hidden');
      }
      return;
    }

    if (listEmpty) {
      listEmpty.classList.add('hidden');
    }

    const cacheBust = Date.now();
    spots.forEach(function (spot) {
      const row = document.createElement('div');
      row.className = 'spot-list-row';

      const left = document.createElement('div');
      left.className = 'flex items-center gap-3.5 min-w-0 flex-1';

      if (spot.badge_image_url) {
        const thumb = document.createElement('img');
        thumb.src = spot.badge_image_url + (spot.badge_image_url.indexOf('?') === -1 ? '?' : '&') + 't=' + cacheBust;
        thumb.alt = (spot.name || 'スポット') + ' バッジ';
        thumb.className = 'spot-list-thumb';
        thumb.loading = 'lazy';
        left.appendChild(thumb);
      } else {
        const placeholder = document.createElement('div');
        placeholder.className = 'spot-list-thumb flex items-center justify-center text-xs font-semibold text-slate-400';
        placeholder.textContent = 'NO IMG';
        left.appendChild(placeholder);
      }

      const meta = document.createElement('div');
      meta.className = 'min-w-0 flex-1 space-y-1';

      const titleLine = document.createElement('div');
      titleLine.className = 'flex flex-wrap items-center gap-2';

      const idSpan = document.createElement('span');
      idSpan.className = 'inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-bold';
      idSpan.textContent = '#' + String(spot.id);
      titleLine.appendChild(idSpan);

      const nameEl = document.createElement('span');
      nameEl.className = 'font-bold text-slate-900 text-sm sm:text-base break-words';
      nameEl.textContent = spot.name || '';
      titleLine.appendChild(nameEl);

      if (spot.category) {
        const catSpan = document.createElement('span');
        catSpan.className = 'inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-xs font-medium';
        catSpan.textContent = spot.category;
        titleLine.appendChild(catSpan);
      }

      meta.appendChild(titleLine);

      const subLine = document.createElement('div');
      subLine.className = 'flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500';

      const locSpan = document.createElement('span');
      locSpan.textContent = ((spot.prefecture || '') + ' ' + (spot.city || '')).trim() || '所在地未設定';
      subLine.appendChild(locSpan);

      const quizSpan = document.createElement('span');
      quizSpan.textContent = 'クイズ ' + String(spot.quiz_count ?? 0) + '問';
      subLine.appendChild(quizSpan);

      const badgeUserSpan = document.createElement('span');
      badgeUserSpan.textContent = '獲得ユーザー ' + String(spot.badge_user_count ?? 0) + '人';
      subLine.appendChild(badgeUserSpan);

      meta.appendChild(subLine);
      left.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-2 shrink-0 justify-end';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer';
      editBtn.textContent = '編集';
      editBtn.addEventListener('click', function () {
        startEditSpot(spot.id);
      });
      actions.appendChild(editBtn);

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'px-3.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer';
      deleteBtn.textContent = '削除';
      deleteBtn.addEventListener('click', function () {
        startDeleteSpot(spot.id);
      });
      actions.appendChild(deleteBtn);

      if (review.available && spot._debug) {
        reviewDecorateRow(row, titleLine, meta, actions, spot);
      }

      row.appendChild(left);
      row.appendChild(actions);
      spotListContainer.appendChild(row);
    });
  }

  async function loadSpotList() {
    if (isListLoading || !viewList) {
      return;
    }
    isListLoading = true;
    hideListError();
    if (listEmpty) {
      listEmpty.classList.add('hidden');
    }
    if (listLoading) {
      listLoading.classList.remove('hidden');
    }
    if (reloadListBtn) {
      reloadListBtn.disabled = true;
    }
    if (spotListContainer) {
      spotListContainer.textContent = '';
    }

    try {
      const res = await fetch('api/admin/list_spots.php', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });

      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        data = null;
      }

      if (!res.ok || !data || data.status !== 'ok' || !Array.isArray(data.spots)) {
        const msg = (data && data.message) ? data.message : 'スポット一覧の取得に失敗しました（HTTP ' + res.status + '）。';
        showListError(msg);
        return;
      }

      await applyListData(data.spots);
    } catch (err) {
      showListError(err && err.message ? err.message : '通信エラーが発生しました。');
    } finally {
      isListLoading = false;
      if (listLoading) {
        listLoading.classList.add('hidden');
      }
      if (reloadListBtn) {
        reloadListBtn.disabled = false;
      }
    }
  }

  function openListView() {
    mode = 'create';
    editingSpotId = null;
    editingSpotName = '';
    editingBadgeUrl = '';
    originalFieldValues = {};
    originalQuizExists = { 1: false, 2: false };
    hideAllUnsetBadges();
    applyModeCopy();
    showView(viewList);
    loadSpotList();
  }

  function hideDeleteError() {
    if (!deleteErrorBox) {
      return;
    }
    deleteErrorBox.textContent = '';
    deleteErrorBox.classList.add('hidden');
  }

  function showDeleteError(message) {
    if (!deleteErrorBox) {
      return;
    }
    deleteErrorBox.textContent = message || 'スポットの削除に失敗しました。';
    deleteErrorBox.classList.remove('hidden');
  }

  async function startDeleteSpot(spotId) {
    hideListError();
    hideDeleteError();

    try {
      const res = await fetch('api/admin/get_spot.php?id=' + encodeURIComponent(String(spotId)), {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });

      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        data = null;
      }

      if (!res.ok || !data || data.status !== 'ok' || !data.spot) {
        const msg = (data && data.message) ? data.message : '削除対象スポットの情報取得に失敗しました（HTTP ' + res.status + '）。';
        showListError(msg);
        return;
      }

      const spot = data.spot;
      const quizzes = Array.isArray(data.quizzes) ? data.quizzes : [];
      const impact = data.impact || {};

      deleteTarget = {
        id: Number(spot.id),
        name: String(spot.name || ''),
      };

      deleteSpotName.textContent = deleteTarget.name;
      deleteSpotId.textContent = String(deleteTarget.id);
      deleteSpotLocation.textContent = ((spot.prefecture || '') + ' ' + (spot.city || '')).trim() || '未設定';
      deleteImpactQuizzes.textContent = String(quizzes.length) + ' 問';
      deleteImpactBadgeUsers.textContent = String(impact.badge_user_count ?? 0) + ' 人';
      deleteImpactQuizLogs.textContent = String(impact.quiz_log_count ?? 0) + ' 件';
      deleteExpectedName.textContent = deleteTarget.name;

      deleteConfirmNameInput.value = '';
      deleteExecuteBtn.disabled = true;
      deleteCancelBtn.disabled = false;

      deleteConfirmPanel.classList.remove('hidden');
      deleteResultPanel.classList.add('hidden');

      showView(viewDelete);
    } catch (err) {
      showListError(err && err.message ? err.message : '通信エラーが発生しました。');
    }
  }

  if (tabCreate) {
    tabCreate.addEventListener('click', function () {
      enterCreateMode();
    });
  }

  if (tabList) {
    tabList.addEventListener('click', function () {
      openListView();
    });
  }

  if (cancelEditBtn) {
    cancelEditBtn.addEventListener('click', function () {
      openListView();
    });
  }

  if (reloadListBtn) {
    reloadListBtn.addEventListener('click', function () {
      loadSpotList();
    });
  }

  if (successToListBtn) {
    successToListBtn.addEventListener('click', function () {
      openListView();
    });
  }

  if (deleteConfirmNameInput) {
    deleteConfirmNameInput.addEventListener('input', function () {
      if (!deleteTarget) {
        deleteExecuteBtn.disabled = true;
        return;
      }
      deleteExecuteBtn.disabled = (deleteConfirmNameInput.value.trim() !== deleteTarget.name);
    });
  }

  if (deleteCancelBtn) {
    deleteCancelBtn.addEventListener('click', function () {
      deleteTarget = null;
      openListView();
    });
  }

  if (deleteDoneBackBtn) {
    deleteDoneBackBtn.addEventListener('click', function () {
      deleteTarget = null;
      openListView();
    });
  }

  if (deleteExecuteBtn) {
    deleteExecuteBtn.addEventListener('click', async function () {
      if (!deleteTarget) {
        return;
      }
      const confirmInput = deleteConfirmNameInput.value.trim();
      if (confirmInput !== deleteTarget.name) {
        showDeleteError('確認のため、スポット名称を正確に入力してください。');
        return;
      }

      hideDeleteError();
      deleteExecuteBtn.disabled = true;
      deleteCancelBtn.disabled = true;
      const originalLabel = deleteExecuteBtn.textContent;
      deleteExecuteBtn.textContent = '削除中...';

      try {
        const formData = new FormData();
        formData.append('spot_id', String(deleteTarget.id));
        formData.append('confirm_name', confirmInput);

        const res = await fetch('api/admin/delete_spot.php', {
          method: 'POST',
          body: formData,
          credentials: 'same-origin',
        });

        let data = null;
        try {
          data = await res.json();
        } catch (_) {
          data = null;
        }

        if (!res.ok || !data || data.status !== 'ok') {
          const msg = (data && data.message) ? data.message : 'スポットの削除に失敗しました（HTTP ' + res.status + '）。';
          showDeleteError(msg);
          deleteExecuteBtn.disabled = (deleteConfirmNameInput.value.trim() !== deleteTarget.name);
          return;
        }

        const deleted = data.deleted || {};
        deleteDoneName.textContent = deleteTarget.name + '（ID: ' + String(data.spot_id) + '）';
        deleteDoneQuizzes.textContent = String(deleted.quizzes ?? 0);
        deleteDoneBadgeUsers.textContent = String(deleted.badge_users ?? 0);
        deleteDoneQuizLogs.textContent = String(deleted.quiz_logs ?? 0);

        deleteConfirmPanel.classList.add('hidden');
        deleteResultPanel.classList.remove('hidden');
        deleteTarget = null;
      } catch (err) {
        showDeleteError(err && err.message ? err.message : '通信エラーが発生しました。');
        if (deleteTarget) {
          deleteExecuteBtn.disabled = (deleteConfirmNameInput.value.trim() !== deleteTarget.name);
        }
      } finally {
        deleteCancelBtn.disabled = false;
        deleteExecuteBtn.textContent = originalLabel;
      }
    });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    const payload = validateForm();
    if (!payload) {
      return;
    }

    validatedPayload = payload;
    hideConfirmError();
    applyModeCopy();

    confirmName.textContent = payload.name;
    confirmCategory.textContent = payload.category;
    confirmLocation.textContent = payload.prefecture + ' ' + payload.city;
    confirmCoords.textContent = payload.latitude + ', ' + payload.longitude;
    confirmDescription.textContent = payload.description;

    if (mode === 'edit' && !badgeDirty && !existingBadgeImage && editingBadgeUrl) {
      confirmBadgeImg.src = editingBadgeUrl + (editingBadgeUrl.indexOf('?') === -1 ? '?' : '&') + 't=' + Date.now();
    } else {
      confirmBadgeImg.src = badgeCanvas.toDataURL('image/png');
    }

    renderConfirmQuizzes(payload.quizzes);

    showView(viewConfirm);
    showConfirmMap(payload.latNum, payload.lngNum);
  });

  backToFormBtn.addEventListener('click', function () {
    hideConfirmError();
    showView(viewForm);
    if (pickerMap) {
      window.setTimeout(function () {
        pickerMap.invalidateSize();
      }, 50);
    }
  });

  submitSpotBtn.addEventListener('click', async function () {
    if (!validatedPayload) {
      return;
    }

    hideConfirmError();
    submitSpotBtn.disabled = true;
    backToFormBtn.disabled = true;
    const originalLabel = submitSpotBtn.textContent;
    submitSpotBtn.textContent = mode === 'edit' ? '更新中...' : '登録中...';

    try {
      const formData = new FormData();
      if (mode === 'edit') {
        formData.append('spot_id', String(editingSpotId));
      }
      formData.append('name', validatedPayload.name);
      formData.append('category', validatedPayload.category);
      formData.append('prefecture', validatedPayload.prefecture);
      formData.append('city', validatedPayload.city);
      formData.append('latitude', validatedPayload.latitude);
      formData.append('longitude', validatedPayload.longitude);
      formData.append('description', validatedPayload.description);
      formData.append('quizzes', JSON.stringify(validatedPayload.quizzes));

      if (mode === 'create' || badgeDirty) {
        const badgeBlob = await exportBadgePngBlob();
        formData.append('badge_image', badgeBlob, 'badge.png');
      }

      const endpoint = mode === 'edit' ? 'api/admin/update_spot.php' : 'api/admin/create_spot.php';
      const res = await fetch(endpoint, {
        method: 'POST',
        body: formData,
        credentials: 'same-origin',
      });

      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        data = null;
      }

      if (!res.ok || !data || data.status !== 'ok') {
        const fallbackErr = mode === 'edit' ? '更新に失敗しました' : '登録に失敗しました';
        const msg = (data && data.message) ? data.message : fallbackErr + '（HTTP ' + res.status + '）。';
        const errs = (data && Array.isArray(data.errors)) ? data.errors : null;
        showConfirmError(msg, errs);
        return;
      }

      successSpotId.textContent = String(data.spot_id);
      successSpotName.textContent = validatedPayload.name;
      if (mode === 'edit' && !badgeDirty && !existingBadgeImage && editingBadgeUrl) {
        successBadgeImg.src = editingBadgeUrl + (editingBadgeUrl.indexOf('?') === -1 ? '?' : '&') + 't=' + Date.now();
      } else {
        successBadgeImg.src = badgeCanvas.toDataURL('image/png');
      }

      applyModeCopy();
      showView(viewSuccess);
    } catch (err) {
      showConfirmError(err && err.message ? err.message : '通信エラーが発生しました。');
    } finally {
      submitSpotBtn.disabled = false;
      backToFormBtn.disabled = false;
      submitSpotBtn.textContent = originalLabel;
    }
  });

  addAnotherBtn.addEventListener('click', function () {
    enterCreateMode();
  });

  // =====================================================================
  // スポット管理（レビューモード）
  // GET api/debug/spots.php が成功した場合のみ UI を JS から生成する（fail-closed）。
  // 書き込みはすべて api/debug/* のみ（api/admin/* は使わない）。
  // =====================================================================
  const REVIEW_STATUS_LABELS = {
    unreviewed: '未確認',
    adjusted: '調整済み',
    accepted: '確認済み許容',
    recheck: '要再検証',
  };

  const REVIEW_FILTERS = [
    ['all', '全件'],
    ['flagged', '要検討のみ'],
    ['FAIL', 'FAILのみ'],
    ['WARN', 'WARNのみ'],
    ['unreviewed', '未確認のみ'],
    ['adjusted', '調整済み'],
    ['accepted', '確認済み許容'],
    ['recheck', '要再検証'],
  ];

  const LINKED_COUNT_LABELS = {
    quiz_logs: 'クイズ回答履歴',
    quizzes: 'クイズ',
    user_badges: '獲得バッジ',
    spot_first_clears: '初クリア記録',
    spot_wiki_enrichments: 'Wiki補強データ',
    user_quiz_scores: 'クイズスコア',
    xp_events: 'XPイベント',
    user_item_effects: 'アイテム効果',
    spot_review_flags: 'レビューフラグ',
  };

  const METERS_PER_DEG_LAT = 111320;

  const RV_BTN_PRIMARY = 'px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer';
  const RV_BTN_SUB = 'px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-800 text-sm font-semibold transition-colors cursor-pointer';
  const RV_BTN_DANGER = 'px-4 py-2 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed text-rose-700 text-sm font-semibold transition-colors cursor-pointer';
  const RV_BTN_SMALL = 'px-3.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold transition-colors cursor-pointer';
  const RV_CARD = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4';

  const review = {
    available: false,
    adminSpots: [],
    debugSpots: [],
    summary: null,
    filter: 'all',
    q: '',
    pref: '',
    ui: null,
    views: [],
    editor: null,
    adder: null,
    deleter: null,
  };

  function rvEl(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) {
      e.className = cls;
    }
    if (text !== undefined && text !== null) {
      e.textContent = text;
    }
    return e;
  }

  function rvButton(label, cls, onClick) {
    const b = rvEl('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function rvField(labelText, control) {
    const wrap = rvEl('div');
    const label = rvEl('label', 'block text-sm font-semibold text-slate-700 mb-1.5', labelText);
    wrap.appendChild(label);
    wrap.appendChild(control);
    return wrap;
  }

  function rvShowMsg(box, kind, text) {
    box.textContent = text;
    box.className = kind === 'ok'
      ? 'bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm font-medium break-words'
      : 'bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm font-medium break-words';
  }

  function rvHideMsg(box) {
    box.textContent = '';
    box.className = 'hidden';
  }

  function rvVerdictBadge(verdict) {
    return rvEl(
      'span',
      'verdict-badge ' + (verdict === 'FAIL' ? 'is-fail' : 'is-warn'),
      '要検討 ' + verdict
    );
  }

  function rvHaversineM(lat1, lng1, lat2, lng2) {
    const R = 6371008.8;
    const toRad = Math.PI / 180;
    const dLat = (lat2 - lat1) * toRad;
    const dLng = (lng2 - lng1) * toRad;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function rvFormatDistance(m) {
    return m < 100 ? m.toFixed(1) : String(Math.round(m));
  }

  function rvRound7(v) {
    return Number(v.toFixed(7));
  }

  function rvParseCoord(inputLat, inputLng) {
    const sLat = String(inputLat.value).trim();
    const sLng = String(inputLng.value).trim();
    if (sLat === '' || sLng === '') {
      return null;
    }
    const lat = Number(sLat);
    const lng = Number(sLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return null;
    }
    return { lat: rvRound7(lat), lng: rvRound7(lng) };
  }

  function rvAddTiles(map) {
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
  }

  async function rvDebugPost(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }
    if (!res.ok || !data || data.status !== 'ok') {
      const msg = (data && data.message) ? data.message : '処理に失敗しました（HTTP ' + res.status + '）。';
      throw new Error(msg);
    }
    return data;
  }

  async function fetchDebugSpots() {
    try {
      const res = await fetch('api/debug/spots.php', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        return null;
      }
      let data = null;
      try {
        data = await res.json();
      } catch (_) {
        return null;
      }
      if (!data || data.status !== 'ok' || !Array.isArray(data.spots) || !data.summary) {
        return null;
      }
      return data;
    } catch (_) {
      return null;
    }
  }

  // サーバーと同じ並び: 未確認FAIL → 未確認WARN → その他、各グループ内は id 昇順
  function rvGroup(s) {
    if (!s.flag || s.flag.status !== 'unreviewed') {
      return 2;
    }
    return s.flag.verdict === 'FAIL' ? 0 : 1;
  }

  function rvSort(spots) {
    return spots.slice().sort(function (a, b) {
      return (rvGroup(a) - rvGroup(b)) || (a.id - b.id);
    });
  }

  function rvComputeSummary(spots) {
    const by = { unreviewed: 0, adjusted: 0, accepted: 0, recheck: 0 };
    let flagged = 0;
    spots.forEach(function (s) {
      if (s.flag) {
        flagged += 1;
        if (Object.prototype.hasOwnProperty.call(by, s.flag.status)) {
          by[s.flag.status] += 1;
        }
      }
    });
    return { total_spots: spots.length, flagged: flagged, by_status: by };
  }

  // 一覧データを受け取り、デバッグAPIが成功すればレビューUIを重ねる。失敗時は従来表示のみ。
  async function applyListData(adminSpots) {
    const dbg = await fetchDebugSpots();
    if (!dbg) {
      rvDestroyUi();
      dbgSyncState(false);
      renderSpotList(adminSpots);
      return;
    }
    review.available = true;
    review.adminSpots = adminSpots;
    review.debugSpots = rvSort(dbg.spots.map(function (s) {
      return Object.assign({}, s, { id: Number(s.id) });
    }));
    review.summary = dbg.summary;
    dbgSyncState(true);
    rvEnsureUi();
    rvRefreshList();
  }

  function rvDestroyUi() {
    review.available = false;
    review.adminSpots = [];
    review.debugSpots = [];
    review.summary = null;
    if (review.ui) {
      review.ui.root.remove();
      review.ui = null;
    }
    rvTeardownEditor();
    rvTeardownAdder();
    review.views.forEach(function (v) {
      v.remove();
    });
    review.views = [];
    review.editor = null;
    review.adder = null;
    review.deleter = null;
  }

  function rvMergedList() {
    const adminById = new Map();
    review.adminSpots.forEach(function (a) {
      adminById.set(Number(a.id), a);
    });
    const out = [];
    const seen = new Set();
    review.debugSpots.forEach(function (d) {
      const a = adminById.get(d.id);
      if (a) {
        out.push(Object.assign({}, a, { _debug: d }));
        seen.add(d.id);
      }
    });
    review.adminSpots.forEach(function (a) {
      if (!seen.has(Number(a.id))) {
        out.push(Object.assign({}, a, { _debug: null }));
      }
    });
    return out;
  }

  function rvMatches(item) {
    const d = item._debug;
    const f = d ? d.flag : null;
    const filter = review.filter;
    if (filter === 'flagged') {
      if (!f) {
        return false;
      }
    } else if (filter === 'FAIL' || filter === 'WARN') {
      if (!f || f.verdict !== filter) {
        return false;
      }
    } else if (filter !== 'all') {
      if (!f || f.status !== filter) {
        return false;
      }
    }
    const pref = item.prefecture || (d ? d.prefecture : '') || '';
    if (review.pref && pref !== review.pref) {
      return false;
    }
    const q = review.q.trim().toLowerCase();
    if (q && String(item.name || '').toLowerCase().indexOf(q) === -1) {
      return false;
    }
    return true;
  }

  function rvSummaryText(summary) {
    const by = summary.by_status || {};
    let text = '要検討 ' + String(summary.flagged) + '件中 未確認 ' + String(by.unreviewed || 0)
      + ' / 調整済み ' + String(by.adjusted || 0)
      + ' / 確認済み許容 ' + String(by.accepted || 0);
    if ((by.recheck || 0) > 0) {
      text += ' / 要再検証 ' + String(by.recheck);
    }
    return text;
  }

  function rvRefreshPrefOptions() {
    const ui = review.ui;
    const set = new Set();
    review.adminSpots.forEach(function (a) {
      if (a.prefecture) {
        set.add(a.prefecture);
      }
    });
    review.debugSpots.forEach(function (d) {
      if (d.prefecture) {
        set.add(d.prefecture);
      }
    });
    const list = Array.from(set).sort(function (a, b) {
      return a.localeCompare(b, 'ja');
    });
    ui.prefSel.textContent = '';
    const all = rvEl('option', '', 'すべての都道府県');
    all.value = '';
    ui.prefSel.appendChild(all);
    list.forEach(function (p) {
      const o = rvEl('option', '', p);
      o.value = p;
      ui.prefSel.appendChild(o);
    });
    if (review.pref && !set.has(review.pref)) {
      review.pref = '';
    }
    ui.prefSel.value = review.pref;
  }

  function rvRefreshList() {
    const ui = review.ui;
    if (!ui) {
      return;
    }
    ui.summary.textContent = rvSummaryText(review.summary);
    rvRefreshPrefOptions();
    const merged = rvMergedList();
    const filtered = merged.filter(rvMatches);
    renderSpotList(filtered);
    ui.count.textContent = '表示 ' + String(filtered.length) + ' / ' + String(merged.length) + '件';
    if (filtered.length === 0 && merged.length > 0) {
      if (listEmpty) {
        listEmpty.classList.add('hidden');
      }
      ui.emptyMsg.classList.remove('hidden');
    } else {
      ui.emptyMsg.classList.add('hidden');
    }
  }

  function rvEnsureUi() {
    if (review.ui) {
      return;
    }
    const root = rvEl('div', 'space-y-3');

    const summary = rvEl('div', 'rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-800 break-words');
    root.appendChild(summary);

    const notice = rvEl('div', 'hidden');
    root.appendChild(notice);

    const controls = rvEl('div', 'grid grid-cols-1 sm:grid-cols-3 gap-2');
    const filterSel = rvEl('select', 'field-input bg-white');
    REVIEW_FILTERS.forEach(function (f) {
      const o = rvEl('option', '', f[1]);
      o.value = f[0];
      filterSel.appendChild(o);
    });
    filterSel.value = review.filter;
    filterSel.setAttribute('aria-label', '絞り込み');
    filterSel.addEventListener('change', function () {
      review.filter = filterSel.value;
      rvRefreshList();
    });
    const prefSel = rvEl('select', 'field-input bg-white');
    prefSel.setAttribute('aria-label', '都道府県');
    prefSel.addEventListener('change', function () {
      review.pref = prefSel.value;
      rvRefreshList();
    });
    const qInput = rvEl('input', 'field-input');
    qInput.type = 'search';
    qInput.placeholder = 'スポット名で検索';
    qInput.setAttribute('aria-label', 'スポット名検索');
    qInput.addEventListener('input', function () {
      review.q = qInput.value;
      rvRefreshList();
    });
    controls.appendChild(filterSel);
    controls.appendChild(prefSel);
    controls.appendChild(qInput);
    root.appendChild(controls);

    const bar = rvEl('div', 'flex flex-wrap items-center justify-between gap-2');
    const count = rvEl('span', 'text-xs font-semibold text-slate-600');
    bar.appendChild(count);
    bar.appendChild(rvButton('スポット追加（ピン管理）', RV_BTN_SMALL, function () {
      rvOpenAdder();
    }));
    root.appendChild(bar);

    const emptyMsg = rvEl('div', 'hidden py-8 text-center text-sm text-slate-500', '条件に一致するスポットがありません。');
    root.appendChild(emptyMsg);

    listErrorBox.parentNode.insertBefore(root, listErrorBox);
    review.ui = {
      root: root,
      summary: summary,
      notice: notice,
      count: count,
      prefSel: prefSel,
      emptyMsg: emptyMsg,
    };
  }

  // 行へのオーバーレイ（renderSpotList から呼ばれる）
  function reviewDecorateRow(row, titleLine, meta, actions, spot) {
    const d = spot._debug;
    const f = d.flag;
    if (f) {
      row.classList.add(f.verdict === 'FAIL' ? 'is-flag-fail' : 'is-flag-warn');
      titleLine.appendChild(rvVerdictBadge(f.verdict));
      titleLine.appendChild(rvEl(
        'span',
        'inline-flex items-center px-2 py-0.5 rounded-full bg-white border border-slate-300 text-slate-700 text-xs font-semibold',
        REVIEW_STATUS_LABELS[f.status] || f.status
      ));
      const reasons = Array.isArray(f.reasons) ? f.reasons : [];
      let text = reasons.length > 0 && reasons[0] ? String(reasons[0].reason || '') : '';
      if (reasons.length > 1) {
        text += '（他' + String(reasons.length - 1) + '件）';
      }
      if (text) {
        meta.appendChild(rvEl('div', 'text-xs text-slate-700 break-words', text));
      }
    }
    actions.classList.add('flex-wrap');
    const pinBtn = rvButton('ピン調整', RV_BTN_SMALL, function () {
      rvOpenEditor(d.id);
    });
    actions.insertBefore(pinBtn, actions.firstChild);
  }

  function rvBackToList(noticeKind, noticeText) {
    showView(viewList);
    rvRefreshList();
    if (review.ui) {
      if (noticeText) {
        rvShowMsg(review.ui.notice, noticeKind, noticeText);
      } else {
        rvHideMsg(review.ui.notice);
      }
    }
  }

  // ------------------------- ピンエディタ -------------------------
  function rvBuildEditor() {
    const view = rvEl('section', 'hidden space-y-4');
    view.id = 'view-pin-editor';
    const card = rvEl('div', RV_CARD);

    const head = rvEl('div', 'flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3');
    const title = rvEl('h2', 'text-base font-bold text-slate-900 break-words');
    head.appendChild(title);
    card.appendChild(head);

    const info = rvEl('div', 'space-y-1 text-sm text-slate-600');
    const loc = rvEl('div');
    const badges = rvEl('div', 'flex flex-wrap items-center gap-2');
    const reasons = rvEl('ul', 'list-disc pl-5 space-y-0.5 text-xs text-slate-700 break-words');
    const statusLine = rvEl('div', 'text-xs text-slate-600 break-words');
    info.appendChild(loc);
    info.appendChild(badges);
    info.appendChild(reasons);
    info.appendChild(statusLine);
    card.appendChild(info);

    const mapEl = rvEl('div', 'review-map');
    card.appendChild(mapEl);

    const coordGrid = rvEl('div', 'grid grid-cols-1 sm:grid-cols-2 gap-3');
    const latIn = rvEl('input', 'field-input font-mono');
    latIn.type = 'text';
    latIn.inputMode = 'decimal';
    const lngIn = rvEl('input', 'field-input font-mono');
    lngIn.type = 'text';
    lngIn.inputMode = 'decimal';
    coordGrid.appendChild(rvField('緯度', latIn));
    coordGrid.appendChild(rvField('経度', lngIn));
    card.appendChild(coordGrid);

    const distRow = rvEl('div', 'flex flex-wrap items-center justify-between gap-2');
    const dist = rvEl('span', 'text-sm font-bold text-slate-900');
    const revertBtn = rvButton('元に戻す', RV_BTN_SUB, function () {
      rvEditorRevert();
    });
    distRow.appendChild(dist);
    distRow.appendChild(revertBtn);
    card.appendChild(distRow);
    card.appendChild(rvEl('p', 'text-xs text-slate-500', 'ピンをドラッグ／地図をタップで移動。矢印キーで1m、Shift+矢印キーで10m移動できます（入力欄にフォーカスがない時）。'));

    const saveBox = rvEl('div', 'space-y-3 border-t border-slate-100 pt-4');
    const statusSel = rvEl('select', 'field-input bg-white');
    Object.keys(REVIEW_STATUS_LABELS).forEach(function (k) {
      const o = rvEl('option', '', REVIEW_STATUS_LABELS[k]);
      o.value = k;
      statusSel.appendChild(o);
    });
    statusSel.addEventListener('change', function () {
      review.editor.statusTouched = true;
    });
    const noteIn = rvEl('input', 'field-input');
    noteIn.type = 'text';
    noteIn.maxLength = 1000;
    noteIn.placeholder = '任意メモ（1000文字以内）';
    const saveGrid = rvEl('div', 'grid grid-cols-1 sm:grid-cols-2 gap-3');
    saveGrid.appendChild(rvField('レビューステータス', statusSel));
    saveGrid.appendChild(rvField('メモ', noteIn));
    saveBox.appendChild(saveGrid);
    card.appendChild(saveBox);

    const msg = rvEl('div', 'hidden');
    card.appendChild(msg);

    const btns = rvEl('div', 'flex flex-wrap items-center gap-2');
    const saveBtn = rvButton('保存', RV_BTN_PRIMARY, function () {
      rvEditorSave();
    });
    const backBtn = rvButton('一覧へ戻る', RV_BTN_SUB, function () {
      rvTeardownEditor();
      rvBackToList();
    });
    const deleteBtn = rvButton('このスポットを削除（デバッグ）', RV_BTN_DANGER, function () {
      const sp = review.editor.spot;
      if (sp) {
        rvOpenDeleter(sp.id);
      }
    });
    btns.appendChild(saveBtn);
    btns.appendChild(backBtn);
    btns.appendChild(deleteBtn);
    card.appendChild(btns);

    view.appendChild(card);
    viewList.parentNode.insertBefore(view, viewList.nextSibling);
    review.views.push(view);

    const ed = {
      view: view, title: title, loc: loc, badges: badges, reasons: reasons, statusLine: statusLine,
      mapEl: mapEl, latIn: latIn, lngIn: lngIn, dist: dist, saveBox: saveBox, statusSel: statusSel,
      noteIn: noteIn, msg: msg, saveBtn: saveBtn, backBtn: backBtn, deleteBtn: deleteBtn,
      map: null, marker: null, origMarker: null,
      spot: null, saved: null, base: null, statusTouched: false,
    };

    function onCoordInput() {
      const pos = rvParseCoord(latIn, lngIn);
      if (pos && ed.marker) {
        ed.marker.setLatLng([pos.lat, pos.lng]);
        ed.map.panTo([pos.lat, pos.lng]);
      }
      rvEditorDerived();
    }
    latIn.addEventListener('input', onCoordInput);
    lngIn.addEventListener('input', onCoordInput);
    return ed;
  }

  function rvEditorMoved(pos) {
    const s = review.editor.saved;
    return !!pos && (pos.lat !== rvRound7(s.lat) || pos.lng !== rvRound7(s.lng));
  }

  // 距離表示と、ステータスの自動既定値（未操作時のみ）を更新
  function rvEditorDerived() {
    const ed = review.editor;
    if (!ed || !ed.spot) {
      return;
    }
    const pos = rvParseCoord(ed.latIn, ed.lngIn);
    if (!pos) {
      ed.dist.textContent = '座標が不正です';
      return;
    }
    const m = rvHaversineM(ed.base.lat, ed.base.lng, pos.lat, pos.lng);
    ed.dist.textContent = '元の位置から ' + rvFormatDistance(m) + 'm';
    const f = ed.spot.flag;
    if (f && !ed.statusTouched) {
      ed.statusSel.value = rvEditorMoved(pos) ? 'adjusted' : f.status;
    }
  }

  function rvEditorSetPos(lat, lng, pan) {
    const ed = review.editor;
    if (!ed || !ed.marker) {
      return;
    }
    const nLat = rvRound7(lat);
    const nLng = rvRound7(lng);
    ed.marker.setLatLng([nLat, nLng]);
    ed.latIn.value = nLat.toFixed(7);
    ed.lngIn.value = nLng.toFixed(7);
    if (pan === 'always') {
      ed.map.panTo([nLat, nLng]);
    } else if (pan === 'ifOut' && !ed.map.getBounds().contains([nLat, nLng])) {
      ed.map.panTo([nLat, nLng]);
    }
    rvEditorDerived();
  }

  function rvEditorRevert() {
    const ed = review.editor;
    if (!ed || !ed.spot) {
      return;
    }
    rvEditorSetPos(ed.base.lat, ed.base.lng, 'always');
  }

  function rvTeardownEditor() {
    const ed = review.editor;
    if (!ed) {
      return;
    }
    if (ed.map) {
      ed.map.remove();
    }
    ed.map = null;
    ed.marker = null;
    ed.origMarker = null;
    ed.spot = null;
    ed.mapEl.textContent = '';
  }

  function rvOpenEditor(spotId) {
    const item = review.debugSpots.find(function (s) {
      return s.id === Number(spotId);
    });
    if (!item) {
      return;
    }
    if (!review.editor) {
      review.editor = rvBuildEditor();
    }
    const ed = review.editor;
    rvTeardownEditor();

    const f = item.flag;
    ed.spot = item;
    ed.saved = { lat: item.latitude, lng: item.longitude };
    ed.base = f ? { lat: f.original_latitude, lng: f.original_longitude } : ed.saved;
    ed.statusTouched = false;

    ed.title.textContent = '#' + String(item.id) + ' ' + item.name;
    ed.loc.textContent = ((item.prefecture || '') + ' ' + (item.city || '')).trim() || '所在地未設定';
    ed.badges.textContent = '';
    ed.reasons.textContent = '';
    if (f) {
      ed.badges.appendChild(rvVerdictBadge(f.verdict));
      (Array.isArray(f.reasons) ? f.reasons : []).forEach(function (r) {
        ed.reasons.appendChild(rvEl('li', '', String((r && r.reason) || '')));
      });
      let st = '現在のステータス: ' + (REVIEW_STATUS_LABELS[f.status] || f.status);
      if (f.note) {
        st += ' / メモ: ' + f.note;
      }
      ed.statusLine.textContent = st;
      ed.statusSel.value = f.status;
      ed.noteIn.value = f.note || '';
      ed.saveBox.classList.remove('hidden');
    } else {
      ed.statusLine.textContent = '要検討フラグなし（座標のみ調整できます）';
      ed.saveBox.classList.add('hidden');
    }
    ed.latIn.value = item.latitude.toFixed(7);
    ed.lngIn.value = item.longitude.toFixed(7);
    rvHideMsg(ed.msg);
    ed.saveBtn.disabled = false;

    showView(ed.view);

    if (typeof L === 'undefined') {
      rvShowMsg(ed.msg, 'error', '地図ライブラリを読み込めませんでした。');
      return;
    }
    ed.map = L.map(ed.mapEl, {
      center: [item.latitude, item.longitude],
      zoom: 17,
      keyboard: false, // 矢印キーはピンの微調整に使う
    });
    rvAddTiles(ed.map);
    if (f && (rvRound7(f.original_latitude) !== rvRound7(item.latitude) || rvRound7(f.original_longitude) !== rvRound7(item.longitude))) {
      ed.origMarker = L.circleMarker([f.original_latitude, f.original_longitude], {
        radius: 9,
        color: '#b91c1c',
        weight: 2,
        fillColor: '#fecaca',
        fillOpacity: 0.8,
      }).addTo(ed.map);
      ed.origMarker.bindTooltip('元の位置');
    }
    ed.marker = L.marker([item.latitude, item.longitude], { draggable: true }).addTo(ed.map);
    ed.marker.on('dragend', function () {
      const p = ed.marker.getLatLng();
      rvEditorSetPos(p.lat, p.lng, null);
    });
    ed.map.on('click', function (ev) {
      rvEditorSetPos(ev.latlng.lat, ev.latlng.lng, null);
    });
    rvEditorDerived();
    window.setTimeout(function () {
      if (ed.map) {
        ed.map.invalidateSize();
      }
    }, 50);
  }

  document.addEventListener('keydown', function (ev) {
    const ed = review.editor;
    if (!ed || !ed.spot || !ed.marker || ed.view.classList.contains('hidden')) {
      return;
    }
    const t = ev.target;
    const tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) {
      return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) {
      return;
    }
    const key = ev.key;
    if (key !== 'ArrowUp' && key !== 'ArrowDown' && key !== 'ArrowLeft' && key !== 'ArrowRight') {
      return;
    }
    ev.preventDefault();
    const step = ev.shiftKey ? 10 : 1; // メートル
    const cur = ed.marker.getLatLng();
    const dLat = step / METERS_PER_DEG_LAT;
    const dLng = step / (METERS_PER_DEG_LAT * Math.cos(cur.lat * Math.PI / 180));
    let lat = cur.lat;
    let lng = cur.lng;
    if (key === 'ArrowUp') {
      lat += dLat;
    } else if (key === 'ArrowDown') {
      lat -= dLat;
    } else if (key === 'ArrowLeft') {
      lng -= dLng;
    } else {
      lng += dLng;
    }
    if (lat > 90 || lat < -90 || lng > 180 || lng < -180) {
      return;
    }
    rvEditorSetPos(lat, lng, 'ifOut');
  });

  // 保存ペイロード構築（純関数的に分離してトレースしやすくする）
  function rvBuildUpdatePayload(spot, pos, status, noteRaw) {
    const f = spot.flag;
    const payload = { spot_id: spot.id };
    const s = spot;
    const moved = pos.lat !== rvRound7(s.latitude) || pos.lng !== rvRound7(s.longitude);
    if (moved) {
      payload.latitude = pos.lat;
      payload.longitude = pos.lng;
    }
    let statusChanged = false;
    let noteChanged = false;
    if (f) {
      const noteNorm = noteRaw.trim();
      statusChanged = status !== f.status;
      noteChanged = noteNorm !== (f.note || '').trim();
      if (moved || statusChanged || noteChanged) {
        payload.status = status;
      }
      if (noteChanged) {
        payload.note = noteNorm === '' ? null : noteNorm;
      }
    }
    const changed = moved || statusChanged || noteChanged;
    return { payload: payload, changed: changed };
  }

  async function rvEditorSave() {
    const ed = review.editor;
    if (!ed || !ed.spot) {
      return;
    }
    rvHideMsg(ed.msg);
    const pos = rvParseCoord(ed.latIn, ed.lngIn);
    if (!pos) {
      rvShowMsg(ed.msg, 'error', '緯度・経度が不正です（緯度 -90〜90 / 経度 -180〜180）。');
      return;
    }
    const noteRaw = ed.noteIn.value;
    if (Array.from(noteRaw.trim()).length > 1000) {
      rvShowMsg(ed.msg, 'error', 'メモは1000文字以内で入力してください。');
      return;
    }
    const built = rvBuildUpdatePayload(ed.spot, pos, ed.statusSel.value, noteRaw);
    if (!built.changed) {
      rvShowMsg(ed.msg, 'error', '変更がありません');
      return;
    }

    ed.saveBtn.disabled = true;
    ed.backBtn.disabled = true;
    ed.deleteBtn.disabled = true;
    const label = ed.saveBtn.textContent;
    ed.saveBtn.textContent = '保存中...';
    try {
      const data = await rvDebugPost('api/debug/spot_update.php', built.payload);
      if (!data.spot || typeof data.spot !== 'object') {
        throw new Error('サーバー応答が不正です。');
      }
      const updated = Object.assign({}, data.spot, { id: Number(data.spot.id) });
      review.debugSpots = rvSort(review.debugSpots.map(function (s) {
        return s.id === updated.id ? updated : s;
      }));
      review.summary = rvComputeSummary(review.debugSpots);
      rvTeardownEditor();
      rvBackToList('ok', '#' + String(updated.id) + ' ' + updated.name + ' を保存しました。');
    } catch (err) {
      rvShowMsg(ed.msg, 'error', err && err.message ? err.message : '通信エラーが発生しました。');
    } finally {
      ed.saveBtn.disabled = false;
      ed.backBtn.disabled = false;
      ed.deleteBtn.disabled = false;
      ed.saveBtn.textContent = label;
    }
  }

  // ------------------------- 削除（デバッグAPI） -------------------------
  function rvBuildDeleter() {
    const view = rvEl('section', 'hidden space-y-4');
    view.id = 'view-pin-delete';
    const card = rvEl('div', RV_CARD);

    const confirmPanel = rvEl('div', 'space-y-4');
    confirmPanel.appendChild(rvEl('h2', 'text-base font-bold text-rose-700', 'スポットを削除（ピン管理）'));
    const target = rvEl('div', 'text-sm text-slate-800 font-semibold break-words');
    confirmPanel.appendChild(target);
    const counts = rvEl('div', 'rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-sm text-slate-700 space-y-1');
    const countsList = rvEl('div');
    counts.appendChild(rvEl('div', 'font-semibold', '一覧データによる関連件数'));
    counts.appendChild(countsList);
    counts.appendChild(rvEl('div', 'text-xs text-slate-500', '※一覧データの値です。そのほかの関連データの件数は削除後に表示されます。'));
    confirmPanel.appendChild(counts);
    confirmPanel.appendChild(rvEl('p', 'text-sm text-rose-700 font-medium', 'この操作は取り消せません。関連データも削除されます。'));

    const expected = rvEl('code', 'block bg-slate-100 rounded-lg px-3 py-2 text-sm break-all');
    const input = rvEl('input', 'field-input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = 'スポット名を入力';
    const confirmField = rvEl('div', 'space-y-2');
    confirmField.appendChild(rvEl('div', 'text-sm font-semibold text-slate-700', '確認のため、次のスポット名を正確に入力してください'));
    confirmField.appendChild(expected);
    confirmField.appendChild(input);
    confirmPanel.appendChild(confirmField);

    const err = rvEl('div', 'hidden');
    confirmPanel.appendChild(err);

    const btns = rvEl('div', 'flex flex-wrap items-center gap-2');
    const exec = rvButton('削除する', RV_BTN_DANGER, function () {
      rvDeleterExecute();
    });
    exec.disabled = true;
    const cancel = rvButton('キャンセル（一覧へ）', RV_BTN_SUB, function () {
      review.deleter.target = null;
      rvBackToList();
    });
    btns.appendChild(exec);
    btns.appendChild(cancel);
    confirmPanel.appendChild(btns);

    const resultPanel = rvEl('div', 'hidden space-y-4');
    resultPanel.appendChild(rvEl('h2', 'text-base font-bold text-emerald-700', '削除しました'));
    const doneName = rvEl('div', 'text-sm font-semibold text-slate-800 break-words');
    resultPanel.appendChild(doneName);
    const doneList = rvEl('ul', 'list-disc pl-5 text-sm text-slate-700 space-y-0.5');
    resultPanel.appendChild(rvEl('div', 'text-sm font-semibold text-slate-700', '削除された関連データ件数'));
    resultPanel.appendChild(doneList);
    resultPanel.appendChild(rvButton('一覧へ戻る', RV_BTN_PRIMARY, function () {
      review.deleter.target = null;
      openListView();
    }));

    card.appendChild(confirmPanel);
    card.appendChild(resultPanel);
    view.appendChild(card);
    viewList.parentNode.insertBefore(view, viewList.nextSibling);
    review.views.push(view);

    const dl = {
      view: view, confirmPanel: confirmPanel, resultPanel: resultPanel, target: target, countsList: countsList,
      expected: expected, input: input, err: err, exec: exec, cancel: cancel, doneName: doneName, doneList: doneList,
      spot: null,
    };
    input.addEventListener('input', function () {
      dl.exec.disabled = !dl.spot || input.value !== dl.spot.name;
    });
    return dl;
  }

  function rvOpenDeleter(spotId) {
    const item = review.debugSpots.find(function (s) {
      return s.id === Number(spotId);
    });
    if (!item) {
      return;
    }
    const admin = review.adminSpots.find(function (a) {
      return Number(a.id) === item.id;
    });
    rvTeardownEditor();
    if (!review.deleter) {
      review.deleter = rvBuildDeleter();
    }
    const dl = review.deleter;
    dl.spot = { id: item.id, name: item.name };
    dl.target.textContent = '#' + String(item.id) + ' ' + item.name
      + '（' + (((item.prefecture || '') + ' ' + (item.city || '')).trim() || '所在地未設定') + '）';
    dl.countsList.textContent = '';
    dl.countsList.appendChild(rvEl('div', '', 'クイズ数: ' + (admin ? String(admin.quiz_count ?? 0) + '問' : '不明')));
    dl.countsList.appendChild(rvEl('div', '', '獲得ユーザー数: ' + (admin ? String(admin.badge_user_count ?? 0) + '人' : '不明')));
    dl.expected.textContent = item.name;
    dl.input.value = '';
    dl.exec.disabled = true;
    dl.cancel.disabled = false;
    rvHideMsg(dl.err);
    dl.confirmPanel.classList.remove('hidden');
    dl.resultPanel.classList.add('hidden');
    showView(dl.view);
  }

  async function rvDeleterExecute() {
    const dl = review.deleter;
    if (!dl || !dl.spot) {
      return;
    }
    // 厳密一致（サーバーも厳密一致のため trim しない）
    if (dl.input.value !== dl.spot.name) {
      rvShowMsg(dl.err, 'error', '確認のため、スポット名を正確に入力してください。');
      return;
    }
    rvHideMsg(dl.err);
    dl.exec.disabled = true;
    dl.cancel.disabled = true;
    const label = dl.exec.textContent;
    dl.exec.textContent = '削除中...';
    try {
      const data = await rvDebugPost('api/debug/spot_delete.php', { spot_id: dl.spot.id, name: dl.spot.name });
      const counts = (data.linked_counts && typeof data.linked_counts === 'object') ? data.linked_counts : {};
      dl.doneName.textContent = '#' + String(dl.spot.id) + ' ' + dl.spot.name;
      dl.doneList.textContent = '';
      Object.keys(counts).forEach(function (k) {
        dl.doneList.appendChild(rvEl('li', '', (LINKED_COUNT_LABELS[k] || k) + ': ' + String(counts[k])));
      });
      dl.confirmPanel.classList.add('hidden');
      dl.resultPanel.classList.remove('hidden');
      dl.spot = null;
    } catch (e) {
      rvShowMsg(dl.err, 'error', e && e.message ? e.message : '通信エラーが発生しました。');
      dl.exec.disabled = !dl.spot || dl.input.value !== dl.spot.name;
    } finally {
      dl.cancel.disabled = false;
      dl.exec.textContent = label;
    }
  }

  // ------------------------- 追加（デバッグAPI） -------------------------
  function rvBuildAdder() {
    const view = rvEl('section', 'hidden space-y-4');
    view.id = 'view-pin-add';
    const card = rvEl('div', RV_CARD);
    card.appendChild(rvEl('h2', 'text-base font-bold text-slate-900 border-b border-slate-100 pb-3', 'スポット追加（ピン管理）'));
    card.appendChild(rvEl('p', 'text-sm text-slate-600', 'スポット本体のみを追加します。クイズ・バッジはここでは作成されません（後付けで編集画面から追加してください）。'));

    const nameIn = rvEl('input', 'field-input');
    nameIn.type = 'text';
    const catIn = rvEl('select', 'field-input bg-white');
    if (inputCategory) {
      Array.prototype.forEach.call(inputCategory.options, function (o) {
        catIn.appendChild(o.cloneNode(true));
      });
      catIn.value = '';
    }
    const prefSel = rvEl('select', 'field-input bg-white');
    if (inputPrefecture) {
      Array.prototype.forEach.call(inputPrefecture.options, function (o) {
        prefSel.appendChild(o.cloneNode(true));
      });
      prefSel.value = '';
    }
    const cityIn = rvEl('input', 'field-input');
    cityIn.type = 'text';

    const grid = rvEl('div', 'grid grid-cols-1 sm:grid-cols-2 gap-3');
    grid.appendChild(rvField('スポット名 *', nameIn));
    grid.appendChild(rvField('カテゴリ *', catIn));
    grid.appendChild(rvField('都道府県 *', prefSel));
    grid.appendChild(rvField('市区町村 *', cityIn));
    card.appendChild(grid);

    card.appendChild(rvEl('p', 'text-xs text-slate-500', '地図をタップしてピンを置き、ドラッグで微調整できます。'));
    const mapEl = rvEl('div', 'review-map');
    card.appendChild(mapEl);

    const latIn = rvEl('input', 'field-input font-mono');
    latIn.type = 'text';
    latIn.inputMode = 'decimal';
    const lngIn = rvEl('input', 'field-input font-mono');
    lngIn.type = 'text';
    lngIn.inputMode = 'decimal';
    const cgrid = rvEl('div', 'grid grid-cols-1 sm:grid-cols-2 gap-3');
    cgrid.appendChild(rvField('緯度 *', latIn));
    cgrid.appendChild(rvField('経度 *', lngIn));
    card.appendChild(cgrid);

    const msg = rvEl('div', 'hidden');
    card.appendChild(msg);

    const btns = rvEl('div', 'flex flex-wrap items-center gap-2');
    const submitBtn = rvButton('追加する', RV_BTN_PRIMARY, function () {
      rvAdderSubmit();
    });
    const backBtn = rvButton('一覧へ戻る', RV_BTN_SUB, function () {
      rvTeardownAdder();
      rvBackToList();
    });
    btns.appendChild(submitBtn);
    btns.appendChild(backBtn);
    card.appendChild(btns);

    view.appendChild(card);
    viewList.parentNode.insertBefore(view, viewList.nextSibling);
    review.views.push(view);

    const ad = {
      geocodeSeq: 0, view: view, nameIn: nameIn, catIn: catIn, prefSel: prefSel, cityIn: cityIn, mapEl: mapEl,
      latIn: latIn, lngIn: lngIn, msg: msg, submitBtn: submitBtn, backBtn: backBtn, map: null, marker: null,
    };

    function onCoordInput() {
      const pos = rvParseCoord(latIn, lngIn);
      if (pos && ad.map) {
        rvAdderPlace(pos.lat, pos.lng, false);
        ad.map.panTo([pos.lat, pos.lng]);
      }
    }
    latIn.addEventListener('input', onCoordInput);
    lngIn.addEventListener('input', onCoordInput);
    return ad;
  }

  function rvAdderPlace(lat, lng, writeInputs) {
    const ad = review.adder;
    if (!ad || !ad.map) {
      return;
    }
    if (!ad.marker) {
      ad.marker = L.marker([lat, lng], { draggable: true }).addTo(ad.map);
      ad.marker.on('dragend', function () {
        const p = ad.marker.getLatLng();
        rvAdderPlace(p.lat, p.lng, true);
      });
    } else {
      ad.marker.setLatLng([lat, lng]);
    }
    if (writeInputs) {
      ad.latIn.value = rvRound7(lat).toFixed(7);
      ad.lngIn.value = rvRound7(lng).toFixed(7);
      const seq = ++ad.geocodeSeq;
      reverseGeocodePrefCity(lat, lng).then(function (result) {
        if (!result || review.adder !== ad || seq !== ad.geocodeSeq) {
          return;
        }
        if (result.prefecture && Array.from(ad.prefSel.options).some(o => o.value === result.prefecture)) {
          ad.prefSel.value = result.prefecture;
        }
        if (result.city) {
          ad.cityIn.value = result.city;
        }
      });
    }
  }

  function rvTeardownAdder() {
    const ad = review.adder;
    if (!ad) {
      return;
    }
    ad.geocodeSeq++;
    if (ad.map) {
      ad.map.remove();
    }
    ad.map = null;
    ad.marker = null;
    ad.mapEl.textContent = '';
  }

  function rvOpenAdder() {
    if (!review.adder) {
      review.adder = rvBuildAdder();
    }
    const ad = review.adder;
    rvTeardownAdder();
    ad.nameIn.value = '';
    ad.catIn.value = '';
    ad.prefSel.value = '';
    ad.cityIn.value = '';
    ad.latIn.value = '';
    ad.lngIn.value = '';
    rvHideMsg(ad.msg);
    ad.submitBtn.disabled = false;
    showView(ad.view);
    if (typeof L === 'undefined') {
      rvShowMsg(ad.msg, 'error', '地図ライブラリを読み込めませんでした。');
      return;
    }
    ad.map = L.map(ad.mapEl, { center: [DEFAULT_LAT, DEFAULT_LNG], zoom: DEFAULT_ZOOM });
    rvAddTiles(ad.map);
    ad.map.on('click', function (ev) {
      rvAdderPlace(ev.latlng.lat, ev.latlng.lng, true);
    });
    window.setTimeout(function () {
      if (ad.map) {
        ad.map.invalidateSize();
      }
    }, 50);
  }

  async function rvAdderSubmit() {
    const ad = review.adder;
    if (!ad) {
      return;
    }
    rvHideMsg(ad.msg);
    const name = ad.nameIn.value.trim();
    const category = ad.catIn.value.trim();
    const prefecture = ad.prefSel.value.trim();
    const city = ad.cityIn.value.trim();
    const missing = [];
    if (!name) {
      missing.push('スポット名');
    }
    if (!category) {
      missing.push('カテゴリ');
    }
    if (!prefecture) {
      missing.push('都道府県');
    }
    if (!city) {
      missing.push('市区町村');
    }
    const pos = rvParseCoord(ad.latIn, ad.lngIn);
    if (!pos) {
      missing.push('緯度・経度（地図をタップして指定）');
    }
    if (missing.length > 0) {
      rvShowMsg(ad.msg, 'error', '次の項目を入力してください: ' + missing.join('、'));
      return;
    }

    ad.submitBtn.disabled = true;
    ad.backBtn.disabled = true;
    const label = ad.submitBtn.textContent;
    ad.submitBtn.textContent = '追加中...';
    try {
      const data = await rvDebugPost('api/debug/spot_create.php', {
        name: name,
        category: category,
        prefecture: prefecture,
        city: city,
        latitude: pos.lat,
        longitude: pos.lng,
      });
      rvTeardownAdder();
      rvBackToList('ok', 'スポットを追加しました（spot_id: ' + String(data.spot_id) + '）。クイズ・バッジは未作成です。');
      loadSpotList();
    } catch (e) {
      rvShowMsg(ad.msg, 'error', e && e.message ? e.message : '通信エラーが発生しました。');
    } finally {
      ad.submitBtn.disabled = false;
      ad.backBtn.disabled = false;
      ad.submitBtn.textContent = label;
    }
  }

  // =====================================================================
  // デバッグモード入室・OFFコントロール（ステージング専用）
  // ページ読み込み時の自動認証は行わない（未登録アカウントの失敗カウンタ保護）。
  // =====================================================================
  const DEBUG_STAGING_HOSTS = [
    'stage-map-riddle.zyuuuukak1n.dev',
    'localhost',
    '127.0.0.1',
  ];

  const isDebugStagingHost = DEBUG_STAGING_HOSTS.indexOf(
    String(window.location.hostname || '').toLowerCase()
  ) !== -1;

  const dbgCtrl = {
    mounted: false,
    hidden: false,
    isOn: false,
    busy: false,
    needsPassword: false,
    ui: null,
  };

  function dbgHideControl() {
    dbgCtrl.hidden = true;
    dbgCtrl.needsPassword = false;
    if (dbgCtrl.ui) {
      dbgCtrl.ui.mount.textContent = '';
      dbgCtrl.ui.mount.className = 'relative hidden';
    }
  }

  function dbgHidePanel() {
    if (!dbgCtrl.ui) {
      return;
    }
    dbgCtrl.ui.panel.classList.add('hidden');
    dbgCtrl.ui.pwForm.classList.add('hidden');
    dbgCtrl.ui.errBox.textContent = '';
    dbgCtrl.ui.errBox.classList.add('hidden');
  }

  function dbgShowPanel(options) {
    if (!dbgCtrl.ui || dbgCtrl.hidden) {
      return;
    }
    const opts = options || {};
    const showForm = Boolean(opts.showForm);
    const errorText = opts.errorText ? String(opts.errorText) : '';

    if (!showForm && !errorText) {
      dbgHidePanel();
      return;
    }

    if (showForm) {
      dbgCtrl.ui.pwForm.classList.remove('hidden');
    } else {
      dbgCtrl.ui.pwForm.classList.add('hidden');
    }

    if (errorText) {
      dbgCtrl.ui.errBox.textContent = errorText;
      dbgCtrl.ui.errBox.classList.remove('hidden');
    } else {
      dbgCtrl.ui.errBox.textContent = '';
      dbgCtrl.ui.errBox.classList.add('hidden');
    }

    dbgCtrl.ui.panel.classList.remove('hidden');
    if (showForm && opts.focusInput) {
      dbgCtrl.ui.pwInput.focus();
    }
  }

  function dbgRenderState() {
    if (!dbgCtrl.ui || dbgCtrl.hidden) {
      return;
    }
    if (dbgCtrl.isOn) {
      dbgCtrl.ui.enterBtn.classList.add('hidden');
      dbgCtrl.ui.onBadge.classList.remove('hidden');
      dbgCtrl.ui.offBtn.classList.remove('hidden');
    } else {
      dbgCtrl.ui.enterBtn.classList.remove('hidden');
      dbgCtrl.ui.onBadge.classList.add('hidden');
      dbgCtrl.ui.offBtn.classList.add('hidden');
    }
  }

  function dbgSyncState(isOn) {
    if (!isDebugStagingHost || !dbgCtrl.mounted || dbgCtrl.hidden) {
      return;
    }
    dbgCtrl.isOn = Boolean(isOn);
    if (dbgCtrl.isOn) {
      dbgCtrl.needsPassword = false;
      dbgHidePanel();
    }
    dbgRenderState();
  }

  function dbgSetBusy(busy) {
    dbgCtrl.busy = Boolean(busy);
    if (!dbgCtrl.ui) {
      return;
    }
    dbgCtrl.ui.enterBtn.disabled = dbgCtrl.busy;
    dbgCtrl.ui.offBtn.disabled = dbgCtrl.busy;
    dbgCtrl.ui.pwInput.disabled = dbgCtrl.busy;
    dbgCtrl.ui.pwSubmitBtn.disabled = dbgCtrl.busy;
  }

  async function dbgPostJson(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }
    return { res: res, data: data };
  }

  async function dbgHandleEnterClick() {
    if (!isDebugStagingHost || dbgCtrl.hidden || dbgCtrl.busy) {
      return;
    }
    if (dbgCtrl.needsPassword) {
      dbgShowPanel({ showForm: true, focusInput: true });
      return;
    }
    dbgSetBusy(true);
    dbgHidePanel();
    try {
      const result = await dbgPostJson('api/debug/auth.php', {});
      const res = result.res;
      const data = result.data;

      if (res.status === 404) {
        dbgHideControl();
        return;
      }
      if (res.ok && data && data.status === 'ok') {
        dbgCtrl.needsPassword = false;
        dbgSyncState(true);
        await loadSpotList();
        return;
      }
      if (res.status === 403) {
        dbgCtrl.needsPassword = true;
        dbgShowPanel({ showForm: true, focusInput: true });
        return;
      }
      const msg = (data && data.message)
        ? data.message
        : 'デバッグ入室に失敗しました（HTTP ' + res.status + '）。';
      dbgShowPanel({ showForm: false, errorText: msg });
    } catch (err) {
      dbgShowPanel({
        showForm: false,
        errorText: err && err.message ? err.message : '通信エラーが発生しました。',
      });
    } finally {
      dbgSetBusy(false);
    }
  }

  async function dbgHandlePasswordSubmit(e) {
    e.preventDefault();
    if (!isDebugStagingHost || dbgCtrl.hidden || dbgCtrl.busy || !dbgCtrl.ui) {
      return;
    }
    const pw = dbgCtrl.ui.pwInput.value;
    dbgCtrl.ui.pwInput.value = '';

    if (!pw) {
      dbgShowPanel({
        showForm: true,
        errorText: 'パスワードを入力してください。',
        focusInput: true,
      });
      return;
    }

    dbgSetBusy(true);
    try {
      const result = await dbgPostJson('api/debug/auth.php', { password: pw });
      const res = result.res;
      const data = result.data;

      if (res.status === 404) {
        dbgHideControl();
        return;
      }
      if (res.ok && data && data.status === 'ok') {
        dbgCtrl.needsPassword = false;
        dbgSyncState(true);
        await loadSpotList();
        return;
      }
      const msg = (data && data.message)
        ? data.message
        : 'デバッグ入室に失敗しました（HTTP ' + res.status + '）。';
      dbgShowPanel({
        showForm: res.status === 403,
        errorText: msg,
        focusInput: res.status === 403,
      });
      if (res.status !== 403) {
        dbgCtrl.needsPassword = false;
      }
    } catch (err) {
      dbgShowPanel({
        showForm: true,
        errorText: err && err.message ? err.message : '通信エラーが発生しました。',
        focusInput: true,
      });
    } finally {
      dbgSetBusy(false);
    }
  }

  async function dbgHandleOffClick() {
    if (!isDebugStagingHost || dbgCtrl.hidden || dbgCtrl.busy) {
      return;
    }
    dbgSetBusy(true);
    dbgHidePanel();
    try {
      const result = await dbgPostJson('api/debug/toggle.php', { on: false });
      const res = result.res;
      const data = result.data;

      if (res.status === 404) {
        dbgHideControl();
        return;
      }
      if (res.ok && data && data.status === 'ok') {
        const wasInReviewView = review.views.some(function (v) {
          return !v.classList.contains('hidden');
        });
        const prevAdminSpots = review.adminSpots.slice();
        rvDestroyUi();
        dbgCtrl.needsPassword = false;
        dbgSyncState(false);
        if (wasInReviewView) {
          showView(viewList);
        }
        if (prevAdminSpots.length > 0) {
          renderSpotList(prevAdminSpots);
        } else if (viewList && !viewList.classList.contains('hidden')) {
          await loadSpotList();
        }
        return;
      }
      const msg = (data && data.message)
        ? data.message
        : 'デバッグモードのOFFに失敗しました（HTTP ' + res.status + '）。';
      dbgShowPanel({ showForm: false, errorText: msg });
    } catch (err) {
      dbgShowPanel({
        showForm: false,
        errorText: err && err.message ? err.message : '通信エラーが発生しました。',
      });
    } finally {
      dbgSetBusy(false);
    }
  }

  function dbgInitControl() {
    if (!isDebugStagingHost) {
      return;
    }
    const mount = document.getElementById('debug-mode-mount');
    if (!mount) {
      return;
    }

    mount.textContent = '';
    mount.className = 'relative flex items-center gap-1.5';

    const enterBtn = rvButton(
      'デバッグ入室',
      'px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 text-xs font-semibold transition-colors cursor-pointer',
      dbgHandleEnterClick
    );

    const onBadge = rvEl(
      'span',
      'hidden inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold',
      'デバッグ ON'
    );

    const offBtn = rvButton(
      'OFFにする',
      'hidden px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 text-xs font-semibold transition-colors cursor-pointer',
      dbgHandleOffClick
    );

    const panel = rvEl(
      'div',
      'hidden absolute right-0 top-full mt-2 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-lg p-3 space-y-2.5 z-40'
    );

    const panelHead = rvEl('div', 'flex items-center justify-between gap-2');
    panelHead.appendChild(rvEl('span', 'text-xs font-bold text-slate-800', 'デバッグモード'));
    const closeBtn = rvButton(
      '閉じる',
      'px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-medium transition-colors cursor-pointer',
      dbgHidePanel
    );
    panelHead.appendChild(closeBtn);
    panel.appendChild(panelHead);

    const pwForm = rvEl('form', 'hidden space-y-2');
    pwForm.appendChild(rvEl(
      'p',
      'text-xs text-slate-700 leading-relaxed',
      'このアカウントは未登録のため、チーム共有パスワードが必要です'
    ));

    const pwRow = rvEl('div', 'flex items-center gap-1.5');
    const pwInput = rvEl(
      'input',
      'flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400'
    );
    pwInput.type = 'password';
    pwInput.autocomplete = 'off';
    pwInput.placeholder = 'パスワード';
    pwInput.setAttribute('aria-label', 'デバッグパスワード');

    const pwSubmitBtn = rvEl(
      'button',
      'px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer shrink-0',
      '入室'
    );
    pwSubmitBtn.type = 'submit';

    pwRow.appendChild(pwInput);
    pwRow.appendChild(pwSubmitBtn);
    pwForm.appendChild(pwRow);
    pwForm.addEventListener('submit', dbgHandlePasswordSubmit);
    panel.appendChild(pwForm);

    const errBox = rvEl(
      'div',
      'hidden text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-2 break-words'
    );
    panel.appendChild(errBox);

    mount.appendChild(enterBtn);
    mount.appendChild(onBadge);
    mount.appendChild(offBtn);
    mount.appendChild(panel);

    dbgCtrl.ui = {
      mount: mount,
      enterBtn: enterBtn,
      onBadge: onBadge,
      offBtn: offBtn,
      panel: panel,
      pwForm: pwForm,
      pwInput: pwInput,
      pwSubmitBtn: pwSubmitBtn,
      errBox: errBox,
    };
    dbgCtrl.mounted = true;
    dbgRenderState();
  }

  initPickerMap();
  applyModeCopy();
  refreshBadgePreview();
  dbgInitControl();
})();
