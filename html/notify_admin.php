<?php
declare(strict_types=1);

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

require_once __DIR__ . '/api/config/db.php';
require_once __DIR__ . '/api/lib/admin_guard.php';

require_once __DIR__ . '/api/lib/admin_nav.php';

$pdo = getDbConnection();
$adminUser = findSpotAdminUser($pdo);
if ($adminUser === null && !debugIsStagingHost()) {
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
  <title>お知らせ・プッシュ管理</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Noto Sans JP', sans-serif; }
    label { min-width: 0; font-weight: 600; }
    input:not([type=checkbox]), select, textarea {
      display: block; width: 100%; margin-top: .35rem; padding: .55rem;
      border: 1px solid #cbd5e1; border-radius: .5rem; background: white; font-weight: 400;
    }
    button, a.login { border-radius: .5rem; padding: .55rem 1rem; background: #0f766e; color: white; }
    button.secondary { background: #e2e8f0; color: #1e293b; }
    button.danger { background: #fff1f2; color: #be123c; }
    button:hover { filter: brightness(.94); }
    button:disabled { opacity: .5; cursor: wait; }
    th, td { padding: .75rem; border-bottom: 1px solid #e2e8f0; white-space: nowrap; text-align: left; }
    th { background: #f1f5f9; }
    td.subject { min-width: 10rem; max-width: 24rem; white-space: normal; overflow-wrap: anywhere; }
  </style>
</head>
<body class="bg-slate-50 text-slate-800">
<?php if ($adminUser !== null) { renderAdminNav('notify', $adminUser); } ?>
<?php if ($adminUser === null): ?>
  <main class="mx-auto mt-20 max-w-md space-y-5 rounded-xl bg-white p-8 shadow-sm">
    <h1 class="text-xl font-bold">お知らせ・プッシュ管理</h1>
    <p>管理者アカウントでログインしてください。</p>
    <a class="login block text-center" href="api/auth/google/login.php?return_to=<?= rawurlencode($_SERVER['REQUEST_URI']) ?>">Googleでログイン</a>
    <p class="text-sm text-slate-600">ログイン後は自動的にこのページに戻ります。</p>
  </main>
</body>
</html>
<?php exit; endif; ?>
<main class="mx-auto max-w-7xl space-y-6 p-4 text-sm sm:p-8">
  <h1 class="text-2xl font-bold">お知らせ・プッシュ管理</h1>
  <section class="space-y-5 rounded-xl bg-white p-4 shadow-sm sm:p-6">
    <div class="flex items-center justify-between">
      <h2 class="text-xl font-bold">お知らせ管理</h2>
      <button type="button" class="secondary" id="new">新規作成</button>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full">
        <thead><tr>
          <th>ID</th><th>種別</th><th>タイトル</th><th>状態</th><th>ポップアップ</th>
          <th>優先度</th><th>掲載期間</th><th>操作</th>
        </tr></thead>
        <tbody id="announcements"></tbody>
      </table>
    </div>
    <form id="editor" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <h3 id="mode" class="col-span-full font-bold">新規作成</h3>
      <input type="hidden" name="id">
      <label>種別<select name="type">
        <option value="info">お知らせ</option><option value="tieup">タイアップ</option><option value="survey">アンケート</option>
      </select></label>
      <label class="lg:col-span-3">タイトル<input name="title" required></label>
      <label class="col-span-full">本文<textarea name="body" rows="4" required></textarea></label>
      <label>リンク種別<select name="link_type">
        <option value="none">なし</option><option value="url">URL</option>
        <option value="screen">アプリ画面</option><option value="survey">アンケート</option>
      </select></label>
      <label class="lg:col-span-2">リンク先<input name="link_value"></label>
      <label>パートナーID<input name="partner_id" type="number"></label>
      <label>状態<select name="status">
        <option value="draft">下書き</option><option value="published">公開</option><option value="archived">アーカイブ</option>
      </select></label>
      <label>優先度<input name="priority" type="number" value="0" required></label>
      <label>掲載開始<input name="starts_at" type="datetime-local"></label>
      <label>掲載終了<input name="ends_at" type="datetime-local"></label>
      <div class="col-span-full flex items-center justify-between">
        <label><input name="is_popup" type="checkbox"> ポップアップ表示</label>
        <button type="submit">保存</button>
      </div>
    </form>
  </section>
  <section class="space-y-5 rounded-xl bg-white p-4 shadow-sm sm:p-6">
    <h2 class="text-xl font-bold">プッシュ予約（キャンペーン）</h2>
    <form id="campaign" class="grid gap-4 sm:grid-cols-2">
      <label class="col-span-full">タイトル<input name="title" required></label>
      <label class="col-span-full">本文<textarea name="body" rows="3" required></textarea></label>
      <label>送信予定（空欄で即時送信）<input name="send_at" type="datetime-local"></label>
      <label>関連するお知らせ<select name="announcement_id"><option value="">なし</option></select></label>
      <label class="col-span-full">追加データ（任意・JSONオブジェクト）<textarea name="data" rows="2" placeholder='{"key":"value"}'></textarea></label>
      <button type="submit" class="col-span-full justify-self-end">予約する</button>
    </form>
    <div class="overflow-x-auto">
      <table class="w-full">
        <thead><tr>
          <th>ID</th><th>タイトル</th><th>送信予定</th><th>状態</th>
          <th>対象</th><th>成功</th><th>失敗</th><th>操作</th>
        </tr></thead>
        <tbody id="campaigns"></tbody>
      </table>
    </div>
  </section>
</main>
<script>
'use strict';
const byId = id => document.getElementById(id);
const editor = byId('editor');
const campaign = byId('campaign');
let announcements = [];

function esc(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
}

function timestamp(value) {
  return value ? value.replace('T', ' ') + ':00' : null;
}

async function api(path, payload) {
  const response = await fetch('api/admin/' + path + '.php', payload === undefined
    ? { cache: 'no-store' }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const text = await response.text();
  let result;
  try {
    result = JSON.parse(text);
  } catch {
    throw new Error(text.slice(0, 300) || '応答がありません（HTTP ' + response.status + '）');
  }
  if (!response.ok || result.ok === false || result.success === false || result.error) {
    throw new Error(result.message || result.error || '通信に失敗しました（HTTP ' + response.status + '）');
  }
  return result;
}

async function run(action, button) {
  if (button) button.disabled = true;
  try {
    await action();
  } catch (error) {
    alert(error.message);
  } finally {
    if (button) button.disabled = false;
  }
}

async function loadAnnouncements() {
  const result = await api('announcements/list');
  announcements = result.announcements;
  byId('announcements').innerHTML = announcements.map((a, index) => `
    <tr>
      <td>${esc(a.id)}</td><td>${esc(a.type)}</td><td class="subject">${esc(a.title)}</td>
      <td>${esc(a.status)}</td><td>${Number(a.is_popup) ? 'あり' : 'なし'}</td><td>${esc(a.priority)}</td>
      <td>${esc(a.starts_at || '指定なし')}〜<br>${esc(a.ends_at || '指定なし')}</td>
      <td>
        <button class="secondary" data-edit="${index}">編集</button>
        <button class="danger" data-delete="${index}">削除</button>
      </td>
    </tr>`).join('') || '<tr><td colspan="8">お知らせはありません。</td></tr>';

  const select = campaign.elements.announcement_id;
  const selected = select.value;
  select.innerHTML = '<option value="">なし</option>' + announcements.map(a =>
    `<option value="${esc(a.id)}">#${esc(a.id)} ${esc(a.title)}</option>`).join('');
  if (announcements.some(a => String(a.id) === selected)) select.value = selected;
}

function resetEditor() {
  editor.reset();
  editor.elements.id.value = '';
  byId('mode').textContent = '新規作成';
}

byId('new').onclick = () => {
  resetEditor();
  editor.elements.title.focus();
};

byId('announcements').onclick = event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { edit, delete: remove } = button.dataset;
  const row = announcements[edit ?? remove];
  if (edit !== undefined) {
    for (const field of editor.elements) {
      if (!field.name) continue;
      const value = row[field.name] ?? '';
      if (field.type === 'checkbox') field.checked = Number(value) === 1;
      else if (field.type === 'datetime-local') field.value = value.slice(0, 16).replace(' ', 'T');
      else field.value = value;
    }
    byId('mode').textContent = '編集中 #' + row.id;
    editor.elements.title.focus();
  } else if (confirm('「' + row.title + '」を削除しますか？')) {
    run(async () => {
      await api('announcements/delete', { id: Number(row.id) });
      if (editor.elements.id.value === String(row.id)) resetEditor();
      await loadAnnouncements();
    }, button);
  }
};

editor.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const item = Object.fromEntries(new FormData(editor));
    if (item.id) item.id = Number(item.id);
    else delete item.id;
    item.partner_id = item.partner_id === '' ? null : Number(item.partner_id);
    item.priority = Number(item.priority);
    item.is_popup = editor.elements.is_popup.checked ? 1 : 0;
    item.starts_at = timestamp(item.starts_at);
    item.ends_at = timestamp(item.ends_at);
    await api('announcements/save', item);
    resetEditor();
    await loadAnnouncements();
  }, event.submitter);
};

async function loadCampaigns() {
  const { campaigns } = await api('campaigns/list');
  byId('campaigns').innerHTML = campaigns.map(c => `
    <tr>
      <td>${esc(c.id)}</td><td class="subject">${esc(c.title)}</td>
      <td>${esc(c.send_at || '即時')}</td><td>${esc(c.status)}</td>
      <td>${esc(c.target_count ?? '—')}</td><td>${esc(c.success_count ?? '—')}</td>
      <td>${esc(c.failure_count ?? c.failed_count ?? '—')}</td>
      <td>${c.status === 'scheduled'
        ? `<button class="danger" data-cancel="${esc(c.id)}">キャンセル</button>` : ''}</td>
    </tr>`).join('') || '<tr><td colspan="8">キャンペーンはありません。</td></tr>';
}

byId('campaigns').onclick = event => {
  const button = event.target.closest('button[data-cancel]');
  if (!button || !confirm('この予約をキャンセルしますか？')) return;
  run(async () => {
    await api('campaigns/cancel', { id: Number(button.dataset.cancel) });
    await loadCampaigns();
  }, button);
};

campaign.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const fields = Object.fromEntries(new FormData(campaign));
    const payload = { title: fields.title, body: fields.body };
    if (fields.send_at) payload.send_at = timestamp(fields.send_at);
    if (fields.announcement_id) payload.announcement_id = Number(fields.announcement_id);
    if (fields.data.trim()) {
      try {
        payload.data = JSON.parse(fields.data);
      } catch {
        throw new Error('追加データのJSON形式を確認してください。');
      }
      if (!payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
        throw new Error('追加データにはJSONオブジェクトを入力してください。');
      }
    }
    await api('campaigns/create', payload);
    campaign.reset();
    await loadCampaigns();
  }, event.submitter);
};

run(loadAnnouncements);
run(loadCampaigns);
</script>
</body>
</html>
