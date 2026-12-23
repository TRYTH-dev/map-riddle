
// ランキング表示（累計／週間／デイリー × レベル／スタンプ／歩数）
const RANKING_METRICS = {
  total: ['level', 'stamps', 'steps'],
  weekly: ['stamps', 'steps'],
  daily: ['stamps', 'steps'],
};
const RANKING_UNITS = { level: 'Lv', stamps: '個', steps: '歩' };

let rankingPeriod = 'total';
let rankingMetric = 'level';
let nicknameModalDismissed = false;

function rankingValueText(metric, value) {
  if (metric === 'level') return `Lv ${value}`;
  return `${value.toLocaleString()}${RANKING_UNITS[metric]}`;
}

function paintRankingTabs() {
  document.querySelectorAll('.ranking-period-tab').forEach((btn) => {
    const active = btn.dataset.period === rankingPeriod;
    btn.className =
      'ranking-period-tab flex-1 py-2.5 text-[13px] font-bold rounded-xl ' +
      (active
        ? 'text-white bg-gradient-to-r from-[#13805B] to-[#0E6648] shadow-md'
        : 'text-[#13805B]/75 hover:text-[#13805B] hover:bg-white/60');
  });
  document.querySelectorAll('.ranking-metric-tab').forEach((btn) => {
    const metric = btn.dataset.metric;
    const enabled = RANKING_METRICS[rankingPeriod].includes(metric);
    const active = metric === rankingMetric;
    btn.disabled = !enabled;
    btn.title = enabled ? '' : '週間・デイリーではレベルは集計していません';
    btn.className =
      'ranking-metric-tab flex-1 py-2 text-[13px] font-bold rounded-full border ' +
      (!enabled
        ? 'border-slate-200 text-slate-300 bg-slate-50'
        : active
          ? 'border-[#13805B] text-white bg-[#13805B]'
          : 'border-[#13805B]/40 text-[#13805B] bg-white');
  });
  const noteEl = document.getElementById('ranking-metric-note');
  if (noteEl) {
    noteEl.classList.toggle('hidden', rankingPeriod === 'total');
  }
}


// ランキング表示

async function loadRanking() {
  const listEl = document.getElementById('ranking-list');
  const statusEl = document.getElementById('ranking-status');
  if (!listEl) return;


  paintRankingTabs();

  if (statusEl) statusEl.textContent = '読み込み中…';
  listEl.innerHTML = '';

  try {

    const res = await fetch(
      `api/ranking.php?period=${rankingPeriod}&metric=${rankingMetric}&limit=50`,
      { credentials: 'same-origin' }
    );
    const data = await res.json();
    if (!res.ok || data.status !== 'ok') throw new Error('ranking fetch failed');

    // 初回（ニックネーム未登録）は登録モーダルを出す（閉じて閲覧だけも可能）
    const entryBtn = document.getElementById('nickname-register-entry');
    if (!data.my_nickname) {
      if (entryBtn) entryBtn.classList.remove('hidden');
      if (!nicknameModalDismissed) showNicknameModal();
    } else if (entryBtn) {
      entryBtn.classList.add('hidden');
    }



    if (statusEl) statusEl.textContent = '';

    if (data.ranking.length === 0) {
      listEl.innerHTML = '<li class="px-4 py-6 text-center text-sm text-slate-500">まだランキングデータがありません</li>';
      return;
    }

    data.ranking.forEach((row) => {
      const li = document.createElement('li');
      li.className =
        'flex items-center gap-3 px-4 py-3 ' +
        (row.is_me ? 'bg-emerald-50 font-bold' : 'bg-white');

      const rankEl = document.createElement('span');
      rankEl.className = 'w-14 shrink-0 text-center text-base font-extrabold text-slate-700';
      const medal =
        row.rank === 1 ? '🥇' :
        row.rank === 2 ? '🥈' :
        row.rank === 3 ? '🥉' : '';
      rankEl.textContent = medal ? `${medal} ${row.rank}位` : `${row.rank}位`;

      const nameEl = document.createElement('span');
      nameEl.className = 'flex-1 min-w-0 truncate text-sm text-slate-800';

      nameEl.textContent = row.nickname + (row.is_me ? '（あなた）' : '');

      const valueEl = document.createElement('span');
      valueEl.className = 'shrink-0 text-base font-extrabold text-[#13805B]';
      valueEl.textContent = rankingValueText(rankingMetric, row.value);

      li.append(rankEl, nameEl, valueEl);

      listEl.appendChild(li);
    });
  } catch (e) {
    console.warn('ranking load failed', e);
    if (statusEl) statusEl.textContent = 'ランキングを読み込めませんでした';
  }
}


function showNicknameModal() {
  const modal = document.getElementById('nickname-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  const input = document.getElementById('nickname-input');
  if (input) input.focus();
}

function hideNicknameModal() {
  nicknameModalDismissed = true;
  const modal = document.getElementById('nickname-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function submitNickname(event) {
  event.preventDefault();
  const input = document.getElementById('nickname-input');
  const errorEl = document.getElementById('nickname-error');
  const nickname = input ? input.value.trim() : '';
  if (!nickname) {
    if (errorEl) {
      errorEl.textContent = 'ニックネームを入力してください。';
      errorEl.classList.remove('hidden');
    }
    if (input) input.focus();
    return;
  }

  try {
    const res = await fetch('api/ranking_nickname.php', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname }),
    });
    const data = await res.json();
    if (!res.ok || data.status !== 'ok') throw new Error('nickname save failed');
    hideNicknameModal();
    loadRanking();
  } catch (e) {
    console.warn('nickname save failed', e);
    if (errorEl) {
      errorEl.textContent = '登録できませんでした。もう一度お試しください。';
      errorEl.classList.remove('hidden');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.ranking-period-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      rankingPeriod = btn.dataset.period;
      if (!RANKING_METRICS[rankingPeriod].includes(rankingMetric)) {
        rankingMetric = RANKING_METRICS[rankingPeriod][0];
      }
      loadRanking();
    });
  });
  document.querySelectorAll('.ranking-metric-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      rankingMetric = btn.dataset.metric;
      loadRanking();
    });
  });
  const form = document.getElementById('nickname-form');
  if (form) form.addEventListener('submit', submitNickname);
  const laterBtn = document.getElementById('nickname-later-btn');
  if (laterBtn) laterBtn.addEventListener('click', hideNicknameModal);
  const entryBtn = document.getElementById('nickname-register-entry');
  if (entryBtn) entryBtn.addEventListener('click', () => { nicknameModalDismissed = false; showNicknameModal(); });
  // Esc / 背景タップでの閉じる操作は共通モーダル基盤へ統一 (Issue #406)
  const modal = document.getElementById('nickname-modal');
  if (modal && window.KankoreModal) {
    window.KankoreModal.registerModal(modal, { onClose: hideNicknameModal });
  } else if (modal) {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) hideNicknameModal();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') hideNicknameModal();
    });
  }
  loadRanking();
});


