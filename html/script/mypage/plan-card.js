/* 今日の観光プラン（マイページ追加カード）
 * 一般的な観光行程表（時刻・昼食・夕食・行きたい場所）に、
 * 観コレのバッジ要素（未獲得バッジ優先・獲得見込み表示）を足したもの。
 * 既存 api/spots.php を使う。is_acquired=false が未訪問＝未獲得バッジ。
 * 移動時間は直線距離からの目安。営業時間データは無いため各自確認。
 */
(function () {
  'use strict';

  var STAY_MIN = 30;        // 1スポットの滞在目安（分）
  var MEAL_MIN = 60;        // 食事の目安（分）
  var WALK_M_PER_MIN = 80;  // 徒歩の目安（4.8km/h）
  var TRANSIT_M_PER_MIN = 300; // 電車・バスの目安（18km/h）
  var WALK_LIMIT_M = 1500;  // これを超えたら電車・バス扱い
  var FILL_RADIUS_M = 5000; // 自動で埋める未訪問スポットの範囲（徒歩）
  var TRANSPORTS = {
    walk: { label: '徒歩',   mPerMin: 80,  extraMin: 0, fillRadiusM: 5000 },  // 4.8km/h
    bike: { label: '自転車', mPerMin: 250, extraMin: 2, fillRadiusM: 10000 }, // 15km/h＋駐輪
    car:  { label: '車',     mPerMin: 500, extraMin: 5, fillRadiusM: 20000 }  // 30km/h＋駐車
  };
  var transportMode = 'walk';
  var PREVIEW_COUNT = 3;

  var state = {
    spots: [],
    unvisited: [],
    wantIds: new Set(),   // 行きたい場所
    expanded: false,
    userPos: null
  };

  function $(id) { return document.getElementById(id); }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function parseTime(value, fallback) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(value || '');
    if (!m) return fallback;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function formatTime(min) {
    var h = Math.floor(min / 60) % 24;
    var mm = min % 60;
    return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function haversineMeters(lat1, lng1, lat2, lng2) {
    var R = 6371000;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLng = (lng2 - lng1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180)
      * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  // 移動の目安。選択中の移動手段で計算する。
  // 徒歩で遠い所だけ、従来通り電車・バス＋待ち時間10分扱い。
  function travelInfo(from, spot) {
    if (!from) return { min: 0, label: '' };
    var m = haversineMeters(from.lat, from.lng, spot.latitude, spot.longitude);
    if (transportMode === 'walk' && m > WALK_LIMIT_M) {
      return { min: Math.ceil(m / TRANSIT_M_PER_MIN) + 10, label: '電車・バス' };
    }
    var t = TRANSPORTS[transportMode] || TRANSPORTS.walk;
    return {
      min: Math.max(1, Math.ceil(m / t.mPerMin) + t.extraMin),
      label: t.label
    };
  }

  function badgeLabel(spot) {
    return spot.is_acquired ? 'バッジ獲得済み' : '未獲得バッジ対象';
  }

  function spotRow(spot, labelText, added) {
    var meta = [spot.category, badgeLabel(spot)].filter(Boolean).join(' ・ ');
    return '<label class="plan-spot-row">'
      + '<input type="checkbox" class="plan-want-check" data-spot-id="' + spot.id + '"'
      + (added ? ' checked' : '') + '>'
      + '<div><div class="plan-spot-name">' + escapeHtml(spot.name)
      + (spot.is_acquired ? '' : ' <span class="plan-spot-badge">未訪問</span>')
      + '</div><div class="plan-spot-meta">' + escapeHtml(meta) + '</div></div>'
      + '<span class="plan-want-label">' + labelText + '</span></label>';
  }

  function renderSearchResults() {
    var q = $('planSearch').value.trim().toLowerCase();
    var box = $('planSearchResults');
    if (!q) { box.innerHTML = ''; return; }
    var hits = state.spots.filter(function (s) {
      return (s.name + ' ' + (s.category || '') + ' ' + (s.city || ''))
        .toLowerCase().indexOf(q) !== -1;
    }).slice(0, 8);
    box.innerHTML = hits.length
      ? hits.map(function (s) {
          var added = state.wantIds.has(s.id);
          return spotRow(s, '', added);
        }).join('')
      : '<p class="plan-card-status">見つかりませんでした。</p>';
  }

  function renderUnvisited() {
    var list = $('planUnvisitedList');
    var total = state.spots.length;
    var rest = state.unvisited.length;
    $('planUnvisitedCount').textContent = 'あと ' + rest + ' / ' + total;
    $('planProgressBar').style.width = total > 0
      ? Math.round((total - rest) / total * 100) + '%'
      : '0%';

    if (rest === 0) {
      list.innerHTML = '<p class="plan-card-status">すべてのスポットを回りました。</p>';
      $('planMoreBtn').style.display = 'none';
      return;
    }

    var shown = state.expanded ? state.unvisited : state.unvisited.slice(0, PREVIEW_COUNT);
    list.innerHTML = shown.map(function (spot) {
      var added = state.wantIds.has(spot.id);
      return spotRow(spot, '', added);
    }).join('');

    $('planMoreBtn').style.display = rest > PREVIEW_COUNT ? '' : 'none';
    $('planMoreBtn').textContent = state.expanded
      ? '閉じる'
      : '未訪問スポットをすべて見る（あと' + rest + '件）';
  }

  function toggleWant(id) {
    if (state.wantIds.has(id)) state.wantIds.delete(id);
    else state.wantIds.add(id);
    renderSearchResults();
    renderUnvisited();
  }

  function buildItinerary() {
    var start = parseTime($('planStartTime').value, 9 * 60);
    var end = parseTime($('planEndTime').value, 19 * 60);
    if (end <= start) end = start + 180;

    var meals = [];
    if ($('planLunchOn').checked) {
      meals.push({ name: '昼食', start: parseTime($('planLunchTime').value, 12 * 60) });
    }
    if ($('planDinnerOn').checked) {
      meals.push({ name: '夕食', start: parseTime($('planDinnerTime').value, 18 * 60) });
    }
    meals = meals
      .filter(function (m) { return m.start >= start && m.start + MEAL_MIN <= end; })
      .sort(function (a, b) { return a.start - b.start; });

    var wants = state.spots.filter(function (s) { return state.wantIds.has(s.id); });
    var fillers = state.unvisited.filter(function (s) { return !state.wantIds.has(s.id); });
    var usedIds = new Set();
    var rows = [];
    var now = start;
    var cur = state.userPos;
    var newBadges = 0;

    function insertMealIfNeeded(nextCost) {
      // 次のスポットが食事時刻にかかるなら、先に食事を入れる
      while (meals.length > 0 && now + nextCost > meals[0].start) {
        var meal = meals.shift();
        var mealStart = Math.max(now, meal.start);
        rows.push({ type: 'meal', name: meal.name, from: mealStart, to: mealStart + MEAL_MIN });
        now = mealStart + MEAL_MIN;
      }
    }

    function pickNext() {
      // 行きたい場所を優先し、無ければ近い未訪問スポットで埋める
      var pool = wants.filter(function (s) { return !usedIds.has(s.id); });
      var isWant = pool.length > 0;
      if (!isWant) {
        pool = fillers.filter(function (s) {
          if (usedIds.has(s.id)) return false;
          if (!cur) return true;
          return haversineMeters(cur.lat, cur.lng, s.latitude, s.longitude) <= (TRANSPORTS[transportMode] || TRANSPORTS.walk).fillRadiusM;
        });
      }
      if (pool.length === 0) return null;
      pool.sort(function (a, b) {
        return travelInfo(cur, a).min - travelInfo(cur, b).min;
      });
      return { spot: pool[0], isWant: isWant };
    }

    while (now < end) {
      var next = pickNext();
      if (!next) break;
      var travel = travelInfo(cur, next.spot);
      insertMealIfNeeded(travel.min + STAY_MIN);
      // 食事を挟んだ後は移動時間を計算し直す（現在地は変わらない）
      travel = travelInfo(cur, next.spot);
      if (now + travel.min + STAY_MIN > end) {
        if (next.isWant) break; // 行きたい場所が入らない場合は無理に詰めない
        usedIds.add(next.spot.id); // 埋めスポットは諦めて次を試す
        continue;
      }
      var arrive = now + travel.min;
      rows.push({
        type: 'spot',
        spot: next.spot,
        isWant: next.isWant,
        travelMin: travel.min,
        travelLabel: travel.label,
        from: arrive,
        to: arrive + STAY_MIN
      });
      if (!next.spot.is_acquired) newBadges++;
      usedIds.add(next.spot.id);
      now = arrive + STAY_MIN;
      cur = { lat: next.spot.latitude, lng: next.spot.longitude };
    }

    // 残った食事（夕食など）を行程の最後に入れる
    while (meals.length > 0) {
      var meal = meals.shift();
      var mealStart = Math.max(now, meal.start);
      if (mealStart + MEAL_MIN > end) break;
      rows.push({ type: 'meal', name: meal.name, from: mealStart, to: mealStart + MEAL_MIN });
      now = mealStart + MEAL_MIN;
    }

    var missedWants = wants.filter(function (s) { return !usedIds.has(s.id); });
    return { rows: rows, start: start, end: end, finish: now, newBadges: newBadges, missedWants: missedWants };
  }

  function renderPlan() {
    var box = $('planResult');
    if (state.spots.length === 0) {
      box.innerHTML = '<p class="plan-card-status">スポットを読み込み中です。少し待ってからもう一度押してください。</p>';
      box.style.display = '';
      return;
    }
    var result = buildItinerary();
    var spotCount = result.rows.filter(function (r) { return r.type === 'spot'; }).length;
    if (spotCount === 0) {
      box.innerHTML = '<p class="plan-card-status">この時間では回れるスポットがありませんでした。終了時刻を遅くしてみてください。</p>';
      box.style.display = '';
      return;
    }

    var html = '<div class="plan-result-meta">'
      + formatTime(result.start) + '〜' + formatTime(result.finish)
      + ' ・ ' + spotCount + 'スポット ・ 新規バッジ見込み ' + result.newBadges + '個'
      + ' ・ 移動手段：' + (TRANSPORTS[transportMode] || TRANSPORTS.walk).label
      + '（移動・滞在は目安、営業時間は各自確認）</div>';

    html += '<div class="plan-timeline-row plan-timeline-start">'
      + '<span class="plan-timeline-time">' + formatTime(result.start) + '</span>'
      + '<span>出発</span></div>';

    result.rows.forEach(function (row) {
      if (row.type === 'meal') {
        html += '<div class="plan-timeline-row plan-timeline-meal">'
          + '<span class="plan-timeline-time">' + formatTime(row.from) + '〜' + formatTime(row.to) + '</span>'
          + '<span>' + escapeHtml(row.name) + '（自由にどうぞ）</span></div>';
        return;
      }
      var meta = [row.spot.category, badgeLabel(row.spot)].filter(Boolean).join(' ・ ');
      var travel = row.travelMin > 0
        ? '<div class="plan-result-meta">移動 約' + row.travelMin + '分（' + row.travelLabel + 'の目安）</div>'
        : '';
      html += travel
        + '<div class="plan-timeline-row">'
        + '<span class="plan-timeline-time">' + formatTime(row.from) + '〜' + formatTime(row.to) + '</span>'
        + '<span><strong>' + escapeHtml(row.spot.name) + '</strong>'
        + '<div class="plan-result-meta">' + escapeHtml(meta) + '</div></span></div>';
    });

    html += '<div class="plan-timeline-row plan-timeline-start">'
      + '<span class="plan-timeline-time">' + formatTime(result.finish) + '</span>'
      + '<span>終了</span></div>';

    if (result.missedWants.length > 0) {
      html += '<p class="plan-card-status">時間内に入らなかった行きたい場所：'
        + result.missedWants.map(function (s) { return escapeHtml(s.name); }).join('、')
        + '。終了時刻を遅くするか、行きたい場所を減らしてみてください。</p>';
    }
    html += '<a class="plan-map-link" href="map.html">地図で見る</a>';
    box.innerHTML = html;
    box.style.display = '';
  }

  function loadSpots() {
    var url = 'api/spots.php';
    if (state.userPos) {
      url += '?user_lat=' + encodeURIComponent(state.userPos.lat)
        + '&user_lng=' + encodeURIComponent(state.userPos.lng);
    }
    fetch(url, { credentials: 'same-origin' })
      .then(function (res) {
        if (!res.ok) throw new Error('spots api ' + res.status);
        return res.json();
      })
      .then(function (data) {
        state.spots = Array.isArray(data.spots) ? data.spots : [];
        // api/spots.php はスポットIDを spot_id で返すので id に揃える
        state.spots.forEach(function (s) { s.id = s.spot_id; });
        state.unvisited = state.spots
          .filter(function (s) { return !s.is_acquired; })
          .sort(function (a, b) {
            var da = a.distance_m == null ? Infinity : a.distance_m;
            var db = b.distance_m == null ? Infinity : b.distance_m;
            return da - db;
          });
            renderUnvisited();
      })
      .catch(function () {
        $('planUnvisitedList').innerHTML =
          '<p class="plan-card-status">スポットを読み込めませんでした。</p>';
      });
  }

  function init() {
    if (!$('planCard')) return;

    $('planMakeBtn').addEventListener('click', renderPlan);
    var transportChips = $('planTransportChips');
    if (transportChips) {
      transportChips.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-transport]');
        if (!btn) return;
        transportMode = btn.getAttribute('data-transport');
        transportChips.querySelectorAll('.plan-chip').forEach(function (c) {
          c.classList.toggle('is-active', c === btn);
        });
        // 既に行程が出ていれば、選んだ移動手段で組み直す
        if ($('planResult').style.display !== 'none') renderPlan();
      });
    }
    $('planSearch').addEventListener('input', renderSearchResults);
    $('planMoreBtn').addEventListener('click', function () {
      state.expanded = !state.expanded;
      renderUnvisited();
    });
    ['planSearchResults', 'planUnvisitedList'].forEach(function (id) {
      $(id).addEventListener('change', function (e) {
        var check = e.target.closest('.plan-want-check');
        if (!check) return;
        toggleWant(Number(check.dataset.spotId));
      });
    });

    // GPSが取れれば現在地から、取れなければ距離なしで組み立てる。
    // 許可ダイアログ待ち等でコールバックが返らない場合に備え、
    // 3.5秒経ったら先に読み込む（読み込み中表示で止めない）。
    var spotsLoaded = false;
    function loadSpotsOnce() {
      if (spotsLoaded) return;
      spotsLoaded = true;
      loadSpots();
    }
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          state.userPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          loadSpotsOnce();
        },
        function () { loadSpotsOnce(); },
        { timeout: 3000, maximumAge: 60000 }
      );
      setTimeout(loadSpotsOnce, 3500);
    } else {
      loadSpotsOnce();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
