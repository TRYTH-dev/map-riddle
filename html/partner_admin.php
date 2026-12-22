<?php
declare(strict_types=1);

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
require_once __DIR__ . '/api/config/db.php';
require_once __DIR__ . '/api/lib/admin_guard.php';

require_once __DIR__ . '/api/lib/admin_nav.php';

$pdo = getDbConnection();
$user = findSpotAdminUser($pdo);
if ($user === null && !debugIsStagingHost()) {
    spotAdminNotFoundPage();
}
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
?>
<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>パートナー・アンケート管理</title>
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
<?php if ($user !== null) { renderAdminNav('partner', $user); } ?>
<main class="max-w-5xl mx-auto p-4 sm:p-8 space-y-6">
<h1 class="text-2xl font-bold">パートナー・アンケート管理</h1>
<?php if ($user === null): ?>
<section>
<p>管理者アカウントでログインしてください。</p>
<a class="inline-block" href="api/auth/google/login.php?return_to=<?= rawurlencode($_SERVER['REQUEST_URI']) ?>">Googleでログイン</a>
</section>
</main></body></html>
<?php exit; endif; ?>
<p role="alert" id="error" class="sticky top-0 bg-rose-50 text-rose-800 empty:hidden p-3"></p>
<section>
<h2>パートナー管理</h2>
<div class="overflow-auto" id="partnersList"></div>
<form id="partners" class="grid gap-4 sm:grid-cols-2 text-sm border-t pt-4">
<h3 class="sm:col-span-2 font-semibold">新規登録</h3>
<label>名称<input name="name" required maxlength="191"></label>
<label>連絡先メール<input name="contact_email" maxlength="191"></label>
<label>メンバーのユーザーID（カンマ区切り）<input name="member_user_ids" placeholder="1,2"></label>
<label>スポットID（カンマ区切り）<input name="spot_ids" placeholder="3,4"></label>
<label><input type="checkbox" name="is_active" checked> 有効</label>
<div class="sm:col-span-2 space-x-2">
<button type="submit">保存</button><button type="reset">新規入力に戻る</button>
</div>
</form>
</section>
<section>
<h2>ポータルアクセス</h2>
<div id="portalList" class="space-y-5 text-sm"></div>
<dialog id="issued" class="rounded-2xl p-5 w-full max-w-xl backdrop:bg-slate-900/50">
<form method="dialog" class="space-y-4">
<h3 class="font-bold"></h3>
<p class="text-rose-700">表示は今回限りです。閉じる前にコピーして安全に保管してください。</p>
<input readonly autocomplete="off" aria-label="発行内容">
<button type="button">コピー</button>
<button>閉じる</button>
</form>
</dialog>
</section>
<section>
<h2>アンケート管理</h2>
<div class="overflow-auto" id="surveysList"></div>
<form id="surveys" class="grid gap-4 sm:grid-cols-2 text-sm border-t pt-4">
<h3 class="sm:col-span-2 font-semibold">新規登録</h3>
<label>パートナーID（任意）<input type="number" name="partner_id" min="1"></label>
<label>タイトル<input name="title" required maxlength="191"></label>
<label class="sm:col-span-2">説明<textarea name="description" maxlength="5000"></textarea></label>
<label>報酬コイン<input name="reward_coins" type="number" min="0" max="10000" required value="20"></label>
<label>状態<select name="status"><option value="draft">下書き</option><option value="published">公開</option><option value="closed">終了</option></select></label>
<label>開始日時<input type="datetime-local" step="1" name="starts_at"></label>
<label>終了日時<input type="datetime-local" step="1" name="ends_at"></label>
<label class="sm:col-span-2">質問（全問必須）
<textarea required name="questions" rows="5" placeholder="single | 来訪回数は？ | 初回,2回以上&#10;rating | 満足度は？"></textarea>
</label>
<p class="sm:col-span-2">1行に1問、種類 | 質問文 | 選択肢1,選択肢2 の順で入力してください。
single（単一選択）と multi（複数選択）は選択肢を2〜10個指定します。
text（自由記述）と rating（5段階評価）は「種類 | 質問文」のみ入力します。</p>
<p class="sm:col-span-2 text-amber-800">編集時の質問欄は空です。保存すると全質問が置き換わり、以前の回答は質問別集計に表示されなくなります。</p>
<div class="sm:col-span-2 space-x-2">
<button type="submit">保存</button><button type="reset">新規入力に戻る</button>
</div>
</form>
</section>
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
function ids(input) {
    if (!input.trim()) return [];
    return input.split(',').map(part => {
        const id = Number(part);
        if (!/^\d+$/.test(part.trim()) || !Number.isSafeInteger(id) || id <= 0) {
            throw new Error('IDは正の整数をカンマで区切ってください。');
        }
        return id;
    });
}

function questions(input) {
    const lines = input.split(/\r?\n/).filter(line => line.trim());
    if (!lines.length) throw new Error('質問を入力してください。');
    return lines.map((line, i) => {
        const parts = line.split('|').map(v => v.trim());
        const [type, title, choices] = parts;
        const choice = ['single', 'multi'].includes(type);
        const options = choice ? (choices || '').split(',').map(v => v.trim()) : null;
        if (!title || parts.length !== (choice ? 3 : 2)
            || (!choice && !['rating', 'text'].includes(type))
            || (choice && (options.length < 2 || options.length > 10 || options.some(v => !v)))) {
            throw new Error('質問 ' + (i + 1) + ' の形式を確認してください。');
        }
        return {type, title, options};
    });
}

function payload(form) {
    const data = Object.fromEntries(new FormData(form));
    if (form.dataset.id) data.id = Number(form.dataset.id);
    if (form.id === 'partners') {
        data.contact_email ||= null;
        data.is_active = Number(form.elements.is_active.checked);
        data.member_user_ids = ids(data.member_user_ids);
        data.spot_ids = ids(data.spot_ids);
    } else {
        data.partner_id = data.partner_id ? Number(data.partner_id) : null;
        data.reward_coins = Number(data.reward_coins);
        data.questions = questions(data.questions);
        for (const field of ['starts_at', 'ends_at']) {
            data[field] = data[field].replace('T', ' ') || null;
        }
    }
    return data;
}

function setup(key) {
    const form = document.getElementById(key);
    const list = document.getElementById(key + 'List');
    const heading = form.querySelector('h3');
    const path = 'admin/' + key + '/';
    const partners = key === 'partners';
    let rows = [];

    async function refresh() {
        if (partners) refreshPortal().catch(e => { errorBox.textContent = e.message; });
        rows = (await api(path + 'list'))[key];
        const columns = partners ? ['名称', '状態', 'メンバーID', 'スポットID'] : ['タイトル', '状態', '質問数', '回答数'];
        list.innerHTML = '<table class="w-full text-sm"><thead><tr>' +
            ['ID', ...columns, '操作'].map(label => '<th>' + label + '</th>').join('') +
            '</tr></thead><tbody>' + rows.map((row, index) => {
                const cells = partners
                    ? [row.name, Number(row.is_active) ? '有効' : '無効', row.member_user_ids, row.spot_ids]
                    : [row.title, row.status, row.question_count, row.response_count];
                return '<tr>' + [row.id, ...cells].map(v => '<td>' + esc(v) + '</td>').join('') +
                    `<td><button data-index="${index}">編集</button>
                    <button data-index="${index}" data-delete>削除</button></td></tr>`;
            }).join('') + '</tbody></table>';
    }

    form.onreset = () => {
        delete form.dataset.id;
        heading.textContent = '新規登録';
    };
    list.onclick = async event => {
        const button = event.target.closest('button');
        if (!button) return;
        const row = rows[button.dataset.index];
        errorBox.textContent = '';
        if (button.hasAttribute('data-delete')) {
            const warning = partners ? 'パートナー登録を削除しますか？' : 'アンケートと全回答を削除しますか？';
            if (!confirm('ID ' + row.id + ' の' + warning)) return;
            button.disabled = true;
            try {
                await api(path + 'delete', {id: Number(row.id)});
                if (form.dataset.id === String(row.id)) form.reset();
                await refresh();
            } catch (e) {
                errorBox.textContent = e.message;
            } finally {
                button.disabled = false;
            }
            return;
        }
        form.reset();
        form.dataset.id = row.id;
        heading.textContent = 'ID ' + row.id + ' を編集中';
        for (const field of form.elements) {
            if (!field.name || field.name === 'questions') continue;
            const value = row[field.name] ?? '';
            if (field.type === 'checkbox') field.checked = Boolean(Number(value));
            else if (field.type === 'datetime-local') field.value = value.replace(' ', 'T');
            else field.value = value;
        }
        form.scrollIntoView();
    };
    form.onsubmit = async event => {
        event.preventDefault();
        errorBox.textContent = '';
        const button = form.querySelector('[type=submit]');
        button.disabled = true;
        try {
            const data = payload(form);
            if (!partners && data.id && !confirm('すべての質問を置き換えますか？')) return;
            await api(path + 'save', data);
            form.reset();
            await refresh();
        } catch (e) {
            errorBox.textContent = e.message;
        } finally {
            button.disabled = false;
        }
    };
    refresh().catch(e => { errorBox.textContent = e.message; });
}
const portalList = document.getElementById('portalList');
const portalPath = 'admin/partners/portal';
const issued = document.getElementById('issued');
const secret = issued.querySelector('input');
const copyButton = issued.querySelector('button');
issued.onclose = () => {
    secret.value = '';
    copyButton.textContent = 'コピー';
};
copyButton.onclick = async () => {
    secret.select();
    try {
        await navigator.clipboard.writeText(secret.value);
        copyButton.textContent = 'コピーしました';
    } catch {
        copyButton.textContent = '選択内容を手動でコピーしてください';
    }
};

async function refreshPortal() {
    const {partners} = await api(portalPath);
    portalList.innerHTML = partners.map(p => `
        <div class="border-t pt-4 space-y-3" data-partner="${Number(p.id)}">
        <h3 class="font-bold">${esc(p.name)}（ID ${Number(p.id)}）</h3>
        <p>アクセスURL　${p.has_token ? '発行済み ' + esc(p.access_token_issued_at) : '未発行'}
        <button data-action="issue_token" data-issued="${p.has_token}">${p.has_token ? '再発行' : '発行'}</button></p>
        <div class="overflow-auto"><table class="w-full">
        <thead><tr><th>ログインID</th><th>状態</th><th>最終ログイン</th><th>操作</th></tr></thead>
        <tbody>${p.credentials.map(c => `
            <tr data-id="${Number(c.id)}"><td>${esc(c.login_id)}</td>
            <td>${c.is_active ? '有効' : '無効'}</td><td>${esc(c.last_login_at || '—')}</td>
            <td><button data-action="reset_password">パスワード再発行</button>
            <button data-action="set_credential_active" data-active="${c.is_active ? 0 : 1}">
            ${c.is_active ? '無効にする' : '有効にする'}</button></td></tr>`).join('')}</tbody>
        </table></div>
        <form class="flex items-end gap-2">
        <label>ログインID<input name="login_id" required maxlength="191" autocomplete="off"></label>
        <button>発行</button></form></div>`).join('') || 'パートナーが登録されていません。';
}

async function updatePortal(button, body, label) {
    errorBox.textContent = '';
    button.disabled = true;
    try {
        const result = await api(portalPath, body);
        if (result.url || result.password) {
            issued.querySelector('h3').textContent = label;
            secret.value = result.url ? new URL(result.url, location.origin).href : result.password;
            issued.showModal();
        }
        await refreshPortal();
    } catch (e) {
        errorBox.textContent = e.message;
    } finally {
        button.disabled = false;
    }
}

portalList.onsubmit = event => {
    event.preventDefault();
    const form = event.target;
    const login_id = form.elements.login_id.value.trim();
    updatePortal(form.querySelector('button'), {
        action: 'issue_credential', partner_id: Number(form.closest('[data-partner]').dataset.partner), login_id
    }, login_id + ' のパスワード');
};
portalList.onclick = event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'issue_token') {
        if (button.dataset.issued === 'true' && !confirm('現在のURLは使用できなくなります。再発行しますか？')) return;
        const partner = button.closest('[data-partner]');
        updatePortal(button, {action, partner_id: Number(partner.dataset.partner)},
            partner.querySelector('h3').textContent + ' のアクセスURL');
        return;
    }
    const row = button.closest('tr');
    const body = {action, credential_id: Number(row.dataset.id)};
    if (action === 'reset_password') {
        if (!confirm('現在のパスワードは使用できなくなります。再発行しますか？')) return;
    } else {
        body.is_active = Number(button.dataset.active);
    }
    updatePortal(button, body, row.cells[0].textContent + ' のパスワード');
};

setup('partners');
setup('surveys');
</script>
</body>
</html>
