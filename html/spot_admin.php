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
if ($adminUser === null) {
    if (!debugIsStagingHost()) {
        spotAdminNotFoundPage();
    }

    $sessionUser = findSpotAdminSessionUser($pdo);
    http_response_code(200);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
?>
<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>スポット管理（管理用）</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;600;700&display=swap" rel="stylesheet">
  <style>body { font-family: 'Noto Sans JP', sans-serif; }</style>
</head>
<body class="min-h-screen grid place-items-center bg-slate-50 p-4 text-slate-800">
  <main class="w-full max-w-md space-y-5 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
    <h1 class="text-xl font-bold">スポット管理（管理用）</h1>
    <?php if ($sessionUser === null): ?>
      <p>この画面を利用するにはログインが必要です。</p>
      <a class="block rounded-lg bg-slate-900 p-3 text-center font-semibold text-white hover:bg-slate-700" href="api/auth/google/login.php?return_to=<?= rawurlencode($_SERVER['REQUEST_URI']) ?>">Googleでログイン</a>
      <p class="text-sm text-slate-600">ログイン後は自動的にこのページに戻ります。</p>
    <?php else: ?>
      <p class="break-all text-sm text-slate-600">ログイン中のアカウント<br><?= htmlspecialchars($sessionUser['email'], ENT_QUOTES, 'UTF-8') ?></p>
      <p>初回のみ、チーム共通のパスワードが必要です。React Native アプリのデバッグモードと同じパスワードを入力してください。</p>
      <form id="entry" method="post" autocomplete="off" class="space-y-3">
        <label for="password" class="block text-sm font-semibold">パスワード</label>
        <input id="password" type="password" required class="w-full rounded-lg border border-slate-300 p-3">
        <p id="error" role="alert" class="text-sm text-red-700"></p>
        <button type="submit" class="w-full rounded-lg bg-slate-900 p-3 font-semibold text-white hover:bg-slate-700 disabled:opacity-50">入室する</button>
      </form>
      <a class="inline-block text-sm text-slate-600 underline" href="api/auth/google/login.php?return_to=<?= rawurlencode($_SERVER['REQUEST_URI']) ?>">別のアカウントでログイン</a>
      <script>
        const form = document.getElementById('entry');
        const input = document.getElementById('password');
        const button = form.querySelector('button');
        const error = document.getElementById('error');
        const fallback = '認証できませんでした。もう一度お試しください。';
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          button.disabled = true;
          error.textContent = '';
          try {
            const request = fetch('api/debug/auth.php', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ password: input.value })
            });
            input.value = '';
            const response = await request;
            if (response.ok) {
              location.reload();
              return;
            }
            const data = await response.json();
            error.textContent = data.message || fallback;
          } catch {
            error.textContent = fallback;
          } finally {
            button.disabled = false;
          }
        });
      </script>
    <?php endif; ?>
  </main>
</body>
</html>
<?php
    exit;
}

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');

$prefectures = [
    '北海道',
    '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県',
    '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
    '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県',
    '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県',
    '鳥取県', '島根県', '岡山県', '広島県', '山口県',
    '徳島県', '香川県', '愛媛県', '高知県',
    '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県',
    '沖縄県',
];

$categories = [];
try {
    $stmt = $pdo->query("SELECT DISTINCT category FROM spots WHERE category IS NOT NULL AND TRIM(category) <> '' ORDER BY category ASC");
    $categories = $stmt->fetchAll(PDO::FETCH_COLUMN);
} catch (Throwable $e) {
    $categories = [];
}
?>
<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>スポット管理（管理用） - 観コレ</title>
  <link rel="icon" href="../ico/ico.png?v=1" />
  <link rel="apple-touch-icon" href="../ico/ico.png?v=1" />

  <!-- Tailwind CSS -->
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@600;700&display=swap" rel="stylesheet">
  <!-- Leaflet 1.9.4 -->
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <link rel="stylesheet" href="css/admin/spot_admin.css?v=4">
</head>
<body class="bg-slate-50 text-slate-900 min-h-screen flex flex-col">
<?php renderAdminNav('spot', $adminUser); ?>

  <header class="w-full bg-white border-b border-slate-200 px-3 py-2.5 flex items-center justify-between sticky top-0 z-30">
    <div class="flex items-center gap-2 min-w-0">
      <button
        id="header-back-btn"
        type="button"
        class="p-1.5 -ml-1 inline-flex items-center justify-center rounded-lg text-slate-800 hover:bg-slate-100 active:bg-slate-200 transition-colors shrink-0"
        title="前の画面に戻る"
        aria-label="前の画面に戻る"
      >
        <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="15 18 9 12 15 6"></polyline>
        </svg>
      </button>
      <h1 class="font-bold text-base text-slate-900 tracking-tight truncate">スポット管理（管理用）</h1>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <div id="debug-mode-mount" class="relative hidden"></div>
      <span class="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium border border-slate-200">
        <?= htmlspecialchars($adminUser['email'], ENT_QUOTES, 'UTF-8') ?>
      </span>
    </div>
  </header>

  <main class="flex-1 w-full max-w-4xl mx-auto px-4 py-6 sm:px-6 sm:py-8 space-y-6">

    <!-- モード切替タブ -->
    <nav class="admin-tabs" aria-label="スポット管理メニュー">
      <button id="tab-create" type="button" class="admin-tab-btn is-active" aria-pressed="true">
        新規追加
      </button>
      <button id="tab-list" type="button" class="admin-tab-btn" aria-pressed="false">
        スポット一覧
      </button>
    </nav>

    <!-- 1. 入力フォーム画面（新規追加・編集兼用） -->
    <section id="view-form" class="space-y-6">
      <div id="edit-mode-banner" class="hidden bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div class="text-sm text-amber-950">
          スポット編集中：<span id="edit-mode-spot-name" class="font-bold"></span>（ID: <span id="edit-mode-spot-id" class="font-mono font-bold"></span>）
        </div>
        <button
          id="cancel-edit-btn"
          type="button"
          class="px-3.5 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/60 text-amber-900 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
        >
          編集をやめて一覧へ戻る
        </button>
      </div>

      <form id="spot-admin-form" novalidate class="space-y-6">

        <!-- スポット情報カード -->
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5">
          <div class="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <svg class="w-5 h-5 text-slate-700 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
            <h2 class="text-base font-bold text-slate-900">1. スポット情報</h2>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="spot-name" class="block text-sm font-semibold text-slate-700 mb-1.5">
                スポット名称 <span class="text-rose-600">*</span><span id="unset-name" class="unset-badge hidden">未設定</span>
              </label>
              <input
                id="spot-name"
                name="name"
                type="text"
                maxlength="100"
                required
                placeholder="例: 神戸ポートタワー"
                class="field-input"
              >
              <p id="err-name" class="field-error hidden"></p>
            </div>

            <div>
              <label for="spot-category" class="block text-sm font-semibold text-slate-700 mb-1.5">
                カテゴリ <span class="text-rose-600">*</span><span id="unset-category" class="unset-badge hidden">未設定</span>
              </label>
              <select id="spot-category" name="category" required class="field-input bg-white">
                <option value="">選択してください</option>
                <?php foreach ($categories as $category): ?>
                  <option value="<?= htmlspecialchars($category, ENT_QUOTES, 'UTF-8') ?>"><?= htmlspecialchars($category, ENT_QUOTES, 'UTF-8') ?></option>
                <?php endforeach; ?>
              </select>
              <p id="err-category" class="field-error hidden"></p>
            </div>

            <div>
              <label for="spot-prefecture" class="block text-sm font-semibold text-slate-700 mb-1.5">
                都道府県 <span class="text-rose-600">*</span><span id="unset-prefecture" class="unset-badge hidden">未設定</span>
              </label>
              <select id="spot-prefecture" name="prefecture" required class="field-input bg-white">
                <option value="">選択してください</option>
                <?php foreach ($prefectures as $pref): ?>
                  <option value="<?= htmlspecialchars($pref, ENT_QUOTES, 'UTF-8') ?>"><?= htmlspecialchars($pref, ENT_QUOTES, 'UTF-8') ?></option>
                <?php endforeach; ?>
              </select>
              <p id="err-prefecture" class="field-error hidden"></p>
            </div>

            <div>
              <label for="spot-city" class="block text-sm font-semibold text-slate-700 mb-1.5">
                市区町村 <span class="text-rose-600">*</span><span id="unset-city" class="unset-badge hidden">未設定</span>
              </label>
              <input
                id="spot-city"
                name="city"
                type="text"
                maxlength="50"
                required
                placeholder="例: 神戸市中央区"
                class="field-input"
              >
              <p id="err-city" class="field-error hidden"></p>
            </div>

            <div>
              <label for="spot-lat" class="block text-sm font-semibold text-slate-700 mb-1.5">
                緯度（Latitude） <span class="text-rose-600">*</span>
              </label>
              <input
                id="spot-lat"
                name="latitude"
                type="number"
                step="any"
                min="-90"
                max="90"
                required
                value="34.6900000"
                class="field-input font-mono"
              >
              <p id="err-latitude" class="field-error hidden"></p>
            </div>

            <div>
              <label for="spot-lng" class="block text-sm font-semibold text-slate-700 mb-1.5">
                経度（Longitude） <span class="text-rose-600">*</span>
              </label>
              <input
                id="spot-lng"
                name="longitude"
                type="number"
                step="any"
                min="-180"
                max="180"
                required
                value="135.1900000"
                class="field-input font-mono"
              >
              <p id="err-longitude" class="field-error hidden"></p>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-sm font-semibold text-slate-700">位置ピッカー（クリックまたはマーカーをドラッグ）</span>
              <span class="text-xs text-slate-500">チェックイン半径: 50m固定</span>
            </div>
            <div id="picker-map" class="w-full rounded-xl border border-slate-200 overflow-hidden bg-slate-100"></div>
          </div>

          <div>
            <label for="spot-description" class="block text-sm font-semibold text-slate-700 mb-1.5">
              紹介文 <span class="text-rose-600">*</span><span id="unset-description" class="unset-badge hidden">未設定</span>
            </label>
            <textarea
              id="spot-description"
              name="description"
              rows="3"
              required
              placeholder="スポットの概要や見どころを入力してください"
              class="field-input"
            ></textarea>
            <p id="err-description" class="field-error hidden"></p>
          </div>
        </div>

        <!-- クイズ1・クイズ2カード -->
        <?php for ($q = 1; $q <= 2; $q++): ?>
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div class="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <svg class="w-5 h-5 text-slate-700 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"></circle>
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
              <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>
            <h2 class="text-base font-bold text-slate-900"><?= $q + 1 ?>. クイズ<?= $q ?></h2>
          </div>

          <div>
            <label for="q<?= $q ?>-question" class="block text-sm font-semibold text-slate-700 mb-1.5">
              問題文 <span class="text-rose-600">*</span><span id="unset-q<?= $q ?>-question" class="unset-badge hidden">未設定</span>
            </label>
            <textarea
              id="q<?= $q ?>-question"
              rows="3"
              required
              placeholder="クイズ<?= $q ?>の問題文を入力してください"
              class="field-input"
            ></textarea>
            <p id="err-q<?= $q ?>-question" class="field-error hidden"></p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <?php for ($c = 1; $c <= 4; $c++): ?>
            <div>
              <label for="q<?= $q ?>-choice-<?= $c ?>" class="block text-sm font-semibold text-slate-700 mb-1.5">
                選択肢<?= $c ?> <span class="text-rose-600">*</span><span id="unset-q<?= $q ?>-choice-<?= $c ?>" class="unset-badge hidden">未設定</span>
              </label>
              <input
                id="q<?= $q ?>-choice-<?= $c ?>"
                type="text"
                maxlength="255"
                required
                placeholder="選択肢<?= $c ?>"
                class="field-input"
              >
              <p id="err-q<?= $q ?>-choice-<?= $c ?>" class="field-error hidden"></p>
            </div>
            <?php endfor; ?>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="q<?= $q ?>-correct" class="block text-sm font-semibold text-slate-700 mb-1.5">
                正解の選択肢番号 <span class="text-rose-600">*</span><span id="unset-q<?= $q ?>-correct" class="unset-badge hidden">未設定</span>
              </label>
              <select id="q<?= $q ?>-correct" required class="field-input bg-white">
                <option value="">選択してください</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4</option>
              </select>
              <p id="err-q<?= $q ?>-correct" class="field-error hidden"></p>
            </div>

            <div>
              <label for="q<?= $q ?>-source-url" class="block text-sm font-semibold text-slate-700 mb-1.5">
                出典URL <span class="text-rose-600">*</span><span id="unset-q<?= $q ?>-source-url" class="unset-badge hidden">未設定</span>
              </label>
              <input
                id="q<?= $q ?>-source-url"
                type="url"
                maxlength="500"
                required
                placeholder="https://example.com/reference"
                class="field-input"
              >
              <p id="err-q<?= $q ?>-source-url" class="field-error hidden"></p>
            </div>
          </div>

          <div>
            <label for="q<?= $q ?>-explanation" class="block text-sm font-semibold text-slate-700 mb-1.5">
              解説 <span class="text-rose-600">*</span><span id="unset-q<?= $q ?>-explanation" class="unset-badge hidden">未設定</span>
            </label>
            <textarea
              id="q<?= $q ?>-explanation"
              rows="2"
              required
              placeholder="正解の背景や豆知識を入力してください"
              class="field-input"
            ></textarea>
            <p id="err-q<?= $q ?>-explanation" class="field-error hidden"></p>
          </div>
        </div>
        <?php endfor; ?>

        <!-- バッジカード -->
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div class="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <svg class="w-5 h-5 text-slate-700 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="6"></circle>
              <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"></path>
            </svg>
            <h2 class="text-base font-bold text-slate-900">4. バッジ画像</h2>
          </div>

          <div class="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <div class="badge-preview-frame rounded-2xl border border-slate-200 p-3 shrink-0">
              <canvas id="badge-preview-canvas" width="512" height="512" class="w-40 h-40 block"></canvas>
            </div>

            <div class="flex-1 w-full space-y-3">
              <div>
                <label for="badge-upload-input" class="block text-sm font-semibold text-slate-700 mb-1.5">
                  画像をアップロードして差し替え
                </label>
                <input
                  id="badge-upload-input"
                  type="file"
                  accept="image/*"
                  class="block w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 cursor-pointer"
                >
                <p id="err-badge" class="field-error hidden"></p>
              </div>

              <div class="flex flex-wrap items-center gap-3">
                <button
                  id="badge-reset-btn"
                  type="button"
                  class="hidden px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
                >
                  テンプレートに戻す
                </button>
                <span id="badge-mode-label" class="text-xs font-medium text-slate-500">テンプレート自動描画（512×512 PNG）</span>
              </div>

              <p id="badge-create-note" class="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
                自動生成はテンプレートの仮バッジです。後から差し替えできます
              </p>
              <p id="badge-edit-note" class="hidden text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 leading-relaxed">
                名称を変更してもバッジ画像は自動では変わりません。作り直す場合は「テンプレートに戻す」を押すか画像をアップロードしてください。
              </p>
            </div>
          </div>
        </div>

        <div id="form-error-summary" class="hidden bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm font-medium"></div>

        <div class="flex justify-end pt-2">
          <button
            id="to-confirm-btn"
            type="submit"
            class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 active:bg-slate-950 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
          >
            入力内容を確認する
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>
      </form>
    </section>

    <!-- 2. 確認画面 -->
    <section id="view-confirm" class="hidden space-y-6">
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-6">
        <div class="border-b border-slate-100 pb-3">
          <h2 id="confirm-heading" class="text-lg font-bold text-slate-900">登録内容の確認</h2>
          <p id="confirm-subtitle" class="text-xs text-slate-500 mt-1">以下の内容でスポット・クイズ2問・バッジを登録します。</p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          <div class="md:col-span-2 space-y-3 text-sm">
            <dl class="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              <div class="grid grid-cols-3 px-4 py-2.5 bg-slate-50/50">
                <dt class="font-semibold text-slate-600">スポット名称</dt>
                <dd id="confirm-name" class="col-span-2 font-bold text-slate-900 break-words"></dd>
              </div>
              <div class="grid grid-cols-3 px-4 py-2.5">
                <dt class="font-semibold text-slate-600">カテゴリ</dt>
                <dd id="confirm-category" class="col-span-2 text-slate-800 break-words"></dd>
              </div>
              <div class="grid grid-cols-3 px-4 py-2.5 bg-slate-50/50">
                <dt class="font-semibold text-slate-600">所在地</dt>
                <dd id="confirm-location" class="col-span-2 text-slate-800 break-words"></dd>
              </div>
              <div class="grid grid-cols-3 px-4 py-2.5">
                <dt class="font-semibold text-slate-600">緯度 / 経度</dt>
                <dd id="confirm-coords" class="col-span-2 font-mono text-xs text-slate-800 self-center"></dd>
              </div>
              <div class="grid grid-cols-3 px-4 py-2.5 bg-slate-50/50">
                <dt class="font-semibold text-slate-600">紹介文</dt>
                <dd id="confirm-description" class="col-span-2 text-slate-800 whitespace-pre-wrap break-words"></dd>
              </div>
            </dl>
          </div>

          <div class="flex flex-col items-center gap-2">
            <span id="confirm-badge-caption" class="text-xs font-semibold text-slate-600">登録バッジ</span>
            <div class="badge-preview-frame rounded-2xl border border-slate-200 p-3">
              <img id="confirm-badge-img" src="" alt="登録バッジプレビュー" class="w-40 h-40 object-contain block">
            </div>
          </div>
        </div>

        <div>
          <span class="block text-xs font-semibold text-slate-600 mb-1.5">地図位置</span>
          <div id="confirm-map" class="w-full rounded-xl border border-slate-200 overflow-hidden bg-slate-100"></div>
        </div>

        <div id="confirm-quizzes" class="grid grid-cols-1 md:grid-cols-2 gap-4"></div>

        <div id="confirm-error-box" class="hidden bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm space-y-1">
          <p id="confirm-error-message" class="font-bold"></p>
          <ul id="confirm-error-list" class="list-disc pl-5 text-xs space-y-0.5 hidden"></ul>
        </div>

        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <button
            id="back-to-form-btn"
            type="button"
            class="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
          >
            入力画面に戻る
          </button>
          <button
            id="submit-spot-btn"
            type="button"
            class="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            この内容で登録する
          </button>
        </div>
      </div>
    </section>

    <!-- 3. 登録完了画面 -->
    <section id="view-success" class="hidden">
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center space-y-5">
        <div class="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
          <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </div>

        <div class="space-y-1">
          <h2 id="success-heading" class="text-xl font-bold text-slate-900">スポットを登録しました</h2>
          <p id="success-subtitle" class="text-sm text-slate-600">マップ・検索・スタンプ帳に自動で反映されます。</p>
        </div>

        <div class="inline-flex flex-col items-center gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4">
          <img id="success-badge-img" src="" alt="登録済みバッジ" class="w-28 h-28 object-contain">
          <div class="text-sm space-y-1">
            <p class="text-slate-500">スポットID: <span id="success-spot-id" class="font-mono font-bold text-slate-900"></span></p>
            <p class="font-bold text-base text-slate-900" id="success-spot-name"></p>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <a
            href="map.html"
            class="w-full sm:w-auto inline-flex items-center justify-center px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors"
          >
            マップで確認する
          </a>
          <button
            id="add-another-btn"
            type="button"
            class="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
          >
            続けて別のスポットを追加
          </button>
          <button
            id="success-to-list-btn"
            type="button"
            class="hidden w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
          >
            一覧へ戻る
          </button>
        </div>
      </div>
    </section>

    <!-- 4. スポット一覧画面（編集・削除） -->
    <section id="view-list" class="hidden space-y-4">
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div class="flex items-center gap-2.5">
            <h2 class="text-base font-bold text-slate-900">スポット一覧（編集・削除）</h2>
            <span id="list-count-badge" class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">0件</span>
          </div>
          <button
            id="reload-list-btn"
            type="button"
            class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            再読み込み
          </button>
        </div>

        <div id="list-error-box" class="hidden bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm font-medium"></div>

        <div id="list-loading" class="hidden py-10 text-center text-sm text-slate-500">
          スポット一覧を読み込んでいます...
        </div>

        <div id="list-empty" class="hidden py-10 text-center text-sm text-slate-500">
          登録されているスポットはありません。
        </div>

        <div id="spot-list-container" class="divide-y divide-slate-100"></div>
      </div>
    </section>

    <!-- 5. スポット削除確認画面 -->
    <section id="view-delete" class="hidden space-y-6">
      <div id="delete-confirm-panel" class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-5">
        <div class="border-b border-slate-100 pb-3">
          <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-xs font-bold mb-2">削除確認</span>
          <h2 id="delete-spot-name" class="text-2xl font-extrabold text-slate-900 break-words"></h2>
        </div>

        <dl class="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-sm">
          <div class="grid grid-cols-3 px-4 py-2.5 bg-slate-50/50">
            <dt class="font-semibold text-slate-600">スポットID</dt>
            <dd id="delete-spot-id" class="col-span-2 font-mono font-bold text-slate-900"></dd>
          </div>
          <div class="grid grid-cols-3 px-4 py-2.5">
            <dt class="font-semibold text-slate-600">所在地</dt>
            <dd id="delete-spot-location" class="col-span-2 text-slate-800 break-words"></dd>
          </div>
          <div class="grid grid-cols-3 px-4 py-2.5 bg-slate-50/50">
            <dt class="font-semibold text-slate-600">削除されるクイズ数</dt>
            <dd id="delete-impact-quizzes" class="col-span-2 font-semibold text-slate-900"></dd>
          </div>
          <div class="grid grid-cols-3 px-4 py-2.5">
            <dt class="font-semibold text-slate-600">バッジ獲得ユーザー数</dt>
            <dd id="delete-impact-badge-users" class="col-span-2 font-semibold text-slate-900"></dd>
          </div>
          <div class="grid grid-cols-3 px-4 py-2.5 bg-slate-50/50">
            <dt class="font-semibold text-slate-600">クイズ回答ログ数</dt>
            <dd id="delete-impact-quiz-logs" class="col-span-2 font-semibold text-slate-900"></dd>
          </div>
        </dl>

        <div class="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-3 text-sm leading-relaxed font-medium">
          削除すると、そのスポットのクイズ・獲得済みバッジ・回答ログも一緒に削除され、元に戻せません。
        </div>

        <div class="space-y-2">
          <label for="delete-confirm-name-input" class="block text-sm font-semibold text-slate-700">
            確認のため、削除対象のスポット名称「<span id="delete-expected-name" class="font-bold text-slate-900"></span>」を正確に入力してください
          </label>
          <input
            id="delete-confirm-name-input"
            type="text"
            autocomplete="off"
            placeholder="スポット名称を入力"
            class="field-input"
          >
        </div>

        <div id="delete-error-box" class="hidden bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm font-medium"></div>

        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <button
            id="delete-cancel-btn"
            type="button"
            class="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
          >
            キャンセル（一覧へ戻る）
          </button>
          <button
            id="delete-execute-btn"
            type="button"
            disabled
            class="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            削除を実行する
          </button>
        </div>
      </div>

      <div id="delete-result-panel" class="hidden bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center space-y-5">
        <div class="w-12 h-12 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
          <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </div>
        <div class="space-y-1">
          <h2 class="text-xl font-bold text-slate-900">スポットを削除しました</h2>
          <p id="delete-done-name" class="text-base font-bold text-slate-800"></p>
        </div>
        <div class="inline-block bg-slate-50 border border-slate-200 rounded-xl px-5 py-3 text-sm text-slate-700 space-y-1">
          <p>削除されたクイズ：<span id="delete-done-quizzes" class="font-bold text-slate-900">0</span> 件</p>
          <p>削除された獲得バッジ：<span id="delete-done-badge-users" class="font-bold text-slate-900">0</span> 件</p>
          <p>削除された回答ログ：<span id="delete-done-quiz-logs" class="font-bold text-slate-900">0</span> 件</p>
        </div>
        <div class="pt-2">
          <button
            id="delete-done-back-btn"
            type="button"
            class="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors cursor-pointer"
          >
            一覧へ戻る
          </button>
        </div>
      </div>
    </section>

  </main>

  <script src="script/admin/spot_admin.js?v=6"></script>
</body>
</html>
