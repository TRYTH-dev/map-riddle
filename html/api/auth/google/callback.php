<?php
declare(strict_types=1);

session_start();

function showLoginError(string $message): void {
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ログイン</title><link rel="stylesheet" href="/script/i18n/language.css">
<script src="/script/i18n/catalog.js"></script>
<script src="/script/i18n/language.js"></script></head><body><main class="auth-message"><select class="kobe-language" aria-label="言語" data-language><option lang="ja" value="ja">日本語</option><option lang="zh-CN" value="zh-CN">简体中文</option><option lang="ko" value="ko">한국어</option><option lang="en" value="en">English</option></select><p>', htmlspecialchars($message, ENT_QUOTES, 'UTF-8'), '</p><a href="/index.html">ログイン画面に戻る</a></main></body></html>';
    exit;
}

$config = require dirname(__DIR__, 2) . '/config/google.php';
require_once dirname(__DIR__, 2) . '/config/db.php';

// Google認証エラー
if (isset($_GET['error'])) {
    http_response_code(400);
    showLoginError('Google 認証がキャンセルされたか、失敗しました。');
}

// 認証コードとstateを確認
$code = $_GET['code'] ?? '';
$state = $_GET['state'] ?? '';

if (
    !is_string($code) ||
    $code === '' ||
    !is_string($state) ||
    !isset($_SESSION['google_oauth_state']) ||
    !hash_equals($_SESSION['google_oauth_state'], $state)
) {
    http_response_code(400);
    showLoginError('認証情報が無効です。もう一度ログインしてください。');
}

unset($_SESSION['google_oauth_state']);

// アクセストークンを取得
$ch = curl_init($config['token_endpoint']);

curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => http_build_query([
        'code'          => $code,
        'client_id'     => $config['client_id'],
        'client_secret' => $config['client_secret'],
        'redirect_uri'  => $config['redirect_uri'],
        'grant_type'    => 'authorization_code',
    ]),
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/x-www-form-urlencoded',
    ],
    CURLOPT_TIMEOUT => 15,
]);

$response = curl_exec($ch);
$statusCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($response === false || $statusCode !== 200) {
    http_response_code(502);
    showLoginError('Google の認証トークンを取得できませんでした。');
}

$tokenData = json_decode($response, true);

if (!is_array($tokenData) || empty($tokenData['access_token'])) {
    http_response_code(502);
    showLoginError('認証トークンの応答が無効です。');
}

// Googleユーザー情報を取得
$ch = curl_init($config['userinfo_endpoint']);

curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        'Authorization: Bearer ' . $tokenData['access_token'],
    ],
    CURLOPT_TIMEOUT => 15,
]);

$userResponse = curl_exec($ch);
$userStatus = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($userResponse === false || $userStatus !== 200) {
    http_response_code(502);
    showLoginError('Google アカウント情報を取得できませんでした。');
}

$user = json_decode($userResponse, true);

if (
    !is_array($user) ||
    empty($user['sub']) ||
    empty($user['email']) ||
    ($user['email_verified'] ?? false) !== true
) {
    http_response_code(401);
    showLoginError('Google アカウントを確認できませんでした。');
}

try {
    $pdo = getDbConnection();

    // google_sub または email で既存ユーザーを検索
    $stmt = $pdo->prepare(
        'SELECT id, google_sub, name, email, language
         FROM users
         WHERE google_sub = :google_sub OR email = :email
         LIMIT 1'
    );
    $stmt->execute([
        ':google_sub' => $user['sub'],
        ':email'      => trim((string)$user['email']),
    ]);
    $existingUser = $stmt->fetch();

    $isNewUser = false;

    if ($existingUser) {
        // email一致でgoogle_subが未更新だった場合も同期
        if ($existingUser['google_sub'] !== $user['sub']) {
            $upd = $pdo->prepare('UPDATE users SET google_sub = :sub WHERE id = :id');
            $upd->execute([':sub' => $user['sub'], ':id' => $existingUser['id']]);
        }

        $resolvedUserId = (int)$existingUser['id'];
        $userName = $existingUser['name'];
        $userEmail = $existingUser['email'];
        $userLang = $existingUser['language'];
    } else {
        $isNewUser = true;
        // 初回ログイン時の新規登録（languageカラムはVARCHAR(10)なので10文字以内に収める）
        $defaultName = mb_substr((string)($user['name'] ?? 'ゲストユーザー'), 0, 100);
        $rawLocale = (string)($user['locale'] ?? 'ja');
        $defaultLanguage = mb_substr($rawLocale, 0, 10);

        $insertStmt = $pdo->prepare(
            'INSERT INTO users (google_sub, name, email, language)
             VALUES (:google_sub, :name, :email, :language)'
        );
        $insertStmt->execute([
            ':google_sub' => $user['sub'],
            ':name'       => $defaultName,
            ':email'      => trim((string)$user['email']),
            ':language'   => $defaultLanguage,
        ]);

        $resolvedUserId = (int)$pdo->lastInsertId();
        $userName = $defaultName;
        $userEmail = trim((string)$user['email']);
        $userLang = $defaultLanguage;
    }

    // 古いアカウントのセッション変数を完全にクリアしてから再生成
    $_SESSION = [];
    session_regenerate_id(true);

    // 全APIで参照できるよう統一して保存
    $_SESSION['user_id'] = $resolvedUserId;
    $_SESSION['email']   = $userEmail;
    $_SESSION['user']    = [
        'id'        => $resolvedUserId,
        'google_id' => $user['sub'],
        'name'      => $userName,
        'email'     => $userEmail,
        'language'  => $userLang,
        'picture'   => $user['picture'] ?? '',
    ];


    // 初回登録時は案内バナー付き、既存ユーザーは通常マップへリダイレクト
    header('Location: ' . ($isNewUser ? '/map.html?welcome=1' : '/map.html'));

    exit;

} catch (Throwable $e) {
    error_log('Google login DB Error: ' . $e->getMessage());
    http_response_code(500);
    showLoginError('ログイン処理に失敗しました。');
}