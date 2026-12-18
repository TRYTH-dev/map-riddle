// ランキング表示
async function loadRanking() {
  const listEl = document.getElementById('ranking-list');
  const statusEl = document.getElementById('ranking-status');
  if (!listEl) return;

  if (statusEl) statusEl.textContent = '読み込み中…';
  listEl.innerHTML = '';

  try {
    const res = await fetch('api/ranking.php?limit=50', { credentials: 'same-origin' });
    const data = await res.json();
    if (!res.ok || data.status !== 'ok') throw new Error('ranking fetch failed');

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
      rankEl.className = 'w-12 shrink-0 text-center text-base font-extrabold text-slate-700';
      rankEl.textContent =
        row.rank === 1 ? '🥇' :
        row.rank === 2 ? '🥈' :
        row.rank === 3 ? '🥉' :
        `${row.rank}位`;

      const nameEl = document.createElement('span');
      nameEl.className = 'flex-1 min-w-0 truncate text-sm text-slate-800';
      nameEl.textContent = row.user_name + (row.is_me ? '（あなた）' : '');

      const scoreEl = document.createElement('span');
      scoreEl.className = 'shrink-0 text-right';
      const scoreNum = document.createElement('span');
      scoreNum.className = 'text-base font-extrabold text-[#13805B]';
      scoreNum.textContent = `${row.total_score}点`;
      const badgeNum = document.createElement('span');
      badgeNum.className = 'block text-[11px] text-slate-500';
      badgeNum.textContent = `バッジ${row.badge_count}個`;
      scoreEl.append(scoreNum, badgeNum);

      li.append(rankEl, nameEl, scoreEl);
      listEl.appendChild(li);
    });
  } catch (e) {
    console.warn('ranking load failed', e);
    if (statusEl) statusEl.textContent = 'ランキングを読み込めませんでした';
  }
}

document.addEventListener('DOMContentLoaded', loadRanking);
