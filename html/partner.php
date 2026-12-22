<?php
declare(strict_types=1);

header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
require_once __DIR__ . '/api/config/db.php';
require_once __DIR__ . '/api/lib/admin_guard.php';
require_once __DIR__ . '/api/lib/partner_portal.php';

session_start();
$pdo = getDbConnection();
$token = is_string($_GET['t'] ?? null) ? $_GET['t'] : null;
$partner = partnerPortalFindByToken($pdo, $token);
if (!$partner) {
    spotAdminNotFoundPage();
}
$portal = partnerPortalSessionPartner($pdo);
if ($portal && (int)$portal['id'] !== (int)$partner['id']) {
    unset($_SESSION['partner_portal']);
    $portal = null;
}
$authorized = $portal !== null;
if (!$authorized && ($user = findSpotAdminSessionUser($pdo))) {
    $stmt = $pdo->prepare('SELECT 1 FROM partner_members WHERE partner_id = ? AND user_id = ?');
    $stmt->execute([$partner['id'], $user['id']]);
    $authorized = (bool)$stmt->fetchColumn();
}
$escapedToken = htmlspecialchars($token, ENT_QUOTES, 'UTF-8');
header('Content-Type: text/html; charset=utf-8');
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
<?php if (!$authorized): ?>
<section class="max-w-md mx-auto">
<p>パートナー企業様専用のページです。発行されたIDとパスワードでログインしてください。</p>
<?php if (($_GET['err'] ?? '') === '1'): ?>
<p role="alert" class="text-rose-700">ログインできませんでした。入力内容をご確認のうえ、再度お試しください。</p>
<?php endif; ?>
<form method="post" action="api/partner/login.php?t=<?= $escapedToken ?>" class="grid gap-4">
<label>ログインID<input name="login_id" autocomplete="username" maxlength="191" required></label>
<label>パスワード<input name="password" type="password" autocomplete="current-password" required></label>
<button>ログイン</button>
</form>
</section>
</main></body></html>
<?php exit; endif; ?>
<?php if ($portal): ?>
<a class="inline-block" href="api/partner/logout.php?t=<?= $escapedToken ?>">ログアウト</a>
<?php endif; ?>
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
    const response = await fetch('api/' + path + '.php?partner_id=<?= (int)$partner['id'] ?>', body ? {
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
