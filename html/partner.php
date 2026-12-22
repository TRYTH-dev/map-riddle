<?php
declare(strict_types=1);

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
require_once __DIR__ . '/api/config/db.php';
require_once __DIR__ . '/api/lib/admin_guard.php';

$pdo = getDbConnection();
$user = findSpotAdminSessionUser($pdo);

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
?>
<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>パートナーレポート</title>
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;600;700&display=swap" rel="stylesheet">
<style type="text/tailwindcss">
body { font-family: 'Noto Sans JP', sans-serif; }
section { @apply rounded-2xl bg-white shadow-sm p-5 space-y-4; }
h2 { @apply font-bold text-lg text-teal-800; }
th, td { @apply border-b p-3 text-left whitespace-nowrap; }
input:not([type=checkbox]), textarea, select { @apply block w-full rounded-lg border p-2 mt-1; }
button, a { @apply rounded-lg bg-slate-800 text-white px-3 py-2 hover:bg-teal-700; }
button[data-delete] { @apply bg-rose-700; }
</style>
</head>
<body class="bg-slate-50 text-slate-800">
<main class="max-w-5xl mx-auto p-4 sm:p-8 space-y-6">
<h1 class="text-2xl font-bold">パートナーレポート</h1>
<?php if ($user === null): ?>
<section>
<p>ご利用にはログインしてください。</p>
<a class="inline-block" href="api/auth/google/login.php?return_to=<?= rawurlencode($_SERVER['REQUEST_URI']) ?>">Googleでログイン</a>
</section>
</main></body></html>
<?php exit; endif; ?>
<p role="alert" id="error" class="sticky top-0 bg-rose-50 text-rose-800 empty:hidden p-3"></p>
<div class="space-y-6" id="report">読み込み中…</div>
</main>
<script>
const errorBox = document.getElementById('error');
function esc(value) {
    const span = document.createElement('span');
    span.textContent = value ?? '';
    return span.innerHTML;
}
async function api(path, body) {
    const response = await fetch('api/' + path + '.php', body ? {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
    } : {});
    const data = await response.json();
    if (!response.ok || data.status !== 'ok') throw new Error(data.message || '通信に失敗しました。');
    return data;
}
const report = document.getElementById('report');
function question(q) {
    let detail = '';
    if (q.option_counts) {
        detail = Object.entries(q.option_counts).map(([option, count]) =>
            `<li>${esc(option)}　${count} 件</li>`).join('');
        detail = '<ul class="mt-2 text-slate-600">' + detail + '</ul>';
    } else if (q.type === 'rating') {
        detail = '平均評価　' + (q.rating_average === null ? '—' : q.rating_average.toFixed(2) + ' / 5');
    }
    return `<div class="border-t pt-3"><h3 class="font-semibold">${esc(q.title)}（${q.answer_count} 件）</h3>${detail}</div>`;
}
api('partner/summary').then(({partner, spots, surveys}) => {
    if (!partner) {
        report.textContent = 'パートナー登録がありません。運営にお問い合わせください。';
        return;
    }
    report.innerHTML = `
        <p class="text-xl font-semibold">${esc(partner.name)}</p>
        <section class="overflow-auto"><h2>スポット別の実績</h2>
        <table class="w-full"><thead><tr><th>スポット名</th><th>バッジ獲得数</th><th>クイズ挑戦数</th><th>正解数</th></tr></thead>
        <tbody>${spots.map(s => `<tr><td>${esc(s.name)}</td><td>${s.badge_count}</td>
            <td>${s.quiz_attempts}</td><td>${s.quiz_clears}</td></tr>`).join('')}</tbody></table></section>
        <h2>アンケート結果</h2>
        ${surveys.map(s => `<section><h2>${esc(s.title)}</h2><p>回答数　${s.response_count} 件</p>
            ${s.questions.map(question).join('')}</section>`).join('') || '対象のアンケートはありません。'}`;
}).catch(e => {
    report.textContent = '';
    errorBox.textContent = e.message;
});
</script>
</body>
</html>
