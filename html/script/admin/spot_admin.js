(function () {
  'use strict';

  const DEFAULT_LAT = 34.69;
  const DEFAULT_LNG = 135.19;
  const DEFAULT_ZOOM = 13;
  const BADGE_SIZE = 512;
  const BADGE_MAX_BYTES = 204800;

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
  const viewForm = document.getElementById('view-form');
  const viewConfirm = document.getElementById('view-confirm');
  const viewSuccess = document.getElementById('view-success');
  const form = document.getElementById('spot-admin-form');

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
  const formErrorSummary = document.getElementById('form-error-summary');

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

  const successBadgeImg = document.getElementById('success-badge-img');
  const successSpotId = document.getElementById('success-spot-id');
  const successSpotName = document.getElementById('success-spot-name');
  const addAnotherBtn = document.getElementById('add-another-btn');

  let pickerMap = null;
  let pickerMarker = null;
  let confirmMap = null;
  let confirmMarker = null;
  let uploadedBadgeImage = null;
  let validatedPayload = null;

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

  function syncLatLngInputs(lat, lng) {
    inputLat.value = lat.toFixed(7);
    inputLng.value = lng.toFixed(7);
    clearFieldError(inputLat, 'err-latitude');
    clearFieldError(inputLng, 'err-longitude');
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

  function refreshBadgePreview() {
    if (uploadedBadgeImage) {
      drawUploadedBadge(uploadedBadgeImage);
    } else {
      drawTemplateBadge();
    }
  }

  inputName.addEventListener('input', refreshBadgePreview);
  inputCategory.addEventListener('input', refreshBadgePreview);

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
    if (!name || Array.from(name).length > 100) {
      recordError(inputName, 'err-name', 'スポット名称は1〜100文字で入力してください。');
    }

    const category = inputCategory.value.trim();
    if (!category || Array.from(category).length > 50) {
      recordError(inputCategory, 'err-category', 'カテゴリは1〜50文字で入力してください。');
    }

    const prefecture = inputPrefecture.value.trim();
    if (!prefecture || Array.from(prefecture).length > 20) {
      recordError(inputPrefecture, 'err-prefecture', '都道府県を選択してください。');
    }

    const city = inputCity.value.trim();
    if (!city || Array.from(city).length > 50) {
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
    if (!description) {
      recordError(inputDescription, 'err-description', '紹介文を入力してください。');
    }

    const quizzes = [];
    for (let q = 1; q <= 2; q++) {
      const qInput = document.getElementById('q' + q + '-question');
      const qText = qInput.value.trim();
      if (!qText) {
        recordError(qInput, 'err-q' + q + '-question', '問題文を入力してください。');
      }

      const choices = {};
      for (let c = 1; c <= 4; c++) {
        const cInput = document.getElementById('q' + q + '-choice-' + c);
        const cVal = cInput.value.trim();
        if (!cVal || Array.from(cVal).length > 255) {
          recordError(cInput, 'err-q' + q + '-choice-' + c, '選択肢' + c + 'は1〜255文字で入力してください。');
        }
        choices['choice_' + c] = cVal;
      }

      const correctInput = document.getElementById('q' + q + '-correct');
      const correctVal = Number(correctInput.value);
      if (!Number.isInteger(correctVal) || correctVal < 1 || correctVal > 4) {
        recordError(correctInput, 'err-q' + q + '-correct', '正解の選択肢番号（1〜4）を選択してください。');
      }

      const expInput = document.getElementById('q' + q + '-explanation');
      const expVal = expInput.value.trim();
      if (!expVal) {
        recordError(expInput, 'err-q' + q + '-explanation', '解説を入力してください。');
      }

      const urlInput = document.getElementById('q' + q + '-source-url');
      const urlVal = urlInput.value.trim();
      if (!isValidHttpUrl(urlVal)) {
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
      urlWrap.textContent = '出典: ';
      const anchor = document.createElement('a');
      anchor.href = q.source_url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.className = 'text-blue-700 underline hover:text-blue-900';
      anchor.textContent = q.source_url;
      urlWrap.appendChild(anchor);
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

  function showView(target) {
    viewForm.classList.add('hidden');
    viewConfirm.classList.add('hidden');
    viewSuccess.classList.add('hidden');
    target.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function hideConfirmError() {
    confirmErrorBox.classList.add('hidden');
    confirmErrorMessage.textContent = '';
    confirmErrorList.textContent = '';
    confirmErrorList.classList.add('hidden');
  }

  function showConfirmError(message, errors) {
    confirmErrorMessage.textContent = message || '登録に失敗しました。';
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

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    const payload = validateForm();
    if (!payload) {
      return;
    }

    validatedPayload = payload;
    hideConfirmError();

    confirmName.textContent = payload.name;
    confirmCategory.textContent = payload.category;
    confirmLocation.textContent = payload.prefecture + ' ' + payload.city;
    confirmCoords.textContent = payload.latitude + ', ' + payload.longitude;
    confirmDescription.textContent = payload.description;
    confirmBadgeImg.src = badgeCanvas.toDataURL('image/png');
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
    submitSpotBtn.textContent = '登録中...';

    try {
      const badgeBlob = await exportBadgePngBlob();
      const formData = new FormData();
      formData.append('name', validatedPayload.name);
      formData.append('category', validatedPayload.category);
      formData.append('prefecture', validatedPayload.prefecture);
      formData.append('city', validatedPayload.city);
      formData.append('latitude', validatedPayload.latitude);
      formData.append('longitude', validatedPayload.longitude);
      formData.append('description', validatedPayload.description);
      formData.append('quizzes', JSON.stringify(validatedPayload.quizzes));
      formData.append('badge_image', badgeBlob, 'badge.png');

      const res = await fetch('api/admin/create_spot.php', {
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
        const msg = (data && data.message) ? data.message : '登録に失敗しました（HTTP ' + res.status + '）。';
        const errs = (data && Array.isArray(data.errors)) ? data.errors : null;
        showConfirmError(msg, errs);
        return;
      }

      successSpotId.textContent = String(data.spot_id);
      successSpotName.textContent = validatedPayload.name;
      successBadgeImg.src = badgeCanvas.toDataURL('image/png');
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
    form.reset();
    inputLat.value = DEFAULT_LAT.toFixed(7);
    inputLng.value = DEFAULT_LNG.toFixed(7);
    uploadedBadgeImage = null;
    validatedPayload = null;
    badgeResetBtn.classList.add('hidden');
    badgeModeLabel.textContent = 'テンプレート自動描画（512×512 PNG）';
    clearAllErrors();
    hideConfirmError();
    if (pickerMarker && pickerMap) {
      pickerMarker.setLatLng([DEFAULT_LAT, DEFAULT_LNG]);
      pickerMap.setView([DEFAULT_LAT, DEFAULT_LNG], DEFAULT_ZOOM);
    }
    refreshBadgePreview();
    showView(viewForm);
    if (pickerMap) {
      window.setTimeout(function () {
        pickerMap.invalidateSize();
      }, 50);
    }
  });

  initPickerMap();
  refreshBadgePreview();
})();
