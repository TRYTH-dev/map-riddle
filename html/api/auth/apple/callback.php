<?php
declare(strict_types=1);

// form_post のクロスサイトPOSTでセッションCookieを受け取るため、
// login.php と同じ Cookie 設定（SameSite=None; Secure）でセッションを開始する。
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => (getenv('SESSION_COOKIE_SECURE') ?: '1') !== '0',
    'httponly' => true,
    'samesite' => 'None',
]);
session_start();
require_once dirname(__DIR__, 2) . '/lib/auth_return.php';

function showLoginError(string $message): void {
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ログイン</title><link rel="stylesheet" href="/script/i18n/language.css">
<script src="/script/i18n/catalog.js"></script>
<script src="/script/i18n/language.js"></script></head><body><main class="auth-message"><select class="kobe-language" aria-label="言語" data-language><option lang="ja" value="ja">日本語</option><option lang="zh-CN" value="zh-CN">简体中文</option><option lang="ko" value="ko">한국어</option><option lang="en" value="en">English</option></select><p>', htmlspecialchars($message, ENT_QUOTES, 'UTF-8'), '</p><a href="/index.html">ログイン画面に戻る</a></main></body></html>';
    exit;
}

try {
    $config = require dirname(__DIR__, 2) . '/config/apple.php';
} catch (Throwable $e) {
    error_log('Apple login config error: ' . $e->getMessage());
    http_response_code(503);
    showLoginError('Apple サインインは現在利用できません。');
}
require_once dirname(__DIR__, 2) . '/config/db.php';
require_once __DIR__ . '/apple_client.php';

// Apple 認証エラー（ユーザーのキャンセル等）
if (isset($_POST['error']) || isset($_GET['error'])) {
    http_response_code(400);
    showLoginError('Apple 認証がキャンセルされたか、失敗しました。');
}

// 認証コードとstateを確認（form_post のため POST で受け取る）
$code = $_POST['code'] ?? '';
$state = $_POST['state'] ?? '';

if (
    !is_string($code) ||
    $code === '' ||
    !is_string($state) ||
    !isset($_SESSION['apple_oauth_state']) ||
    !hash_equals((string)$_SESSION['apple_oauth_state'], $state)
) {
    http_response_code(400);
    showLoginError('認証情報が無効です。もう一度ログインしてください。');
}

$expectedNonce = isset($_SESSION['apple_oauth_nonce']) ? (string)$_SESSION['apple_oauth_nonce'] : null;
unset($_SESSION['apple_oauth_state'], $_SESSION['apple_oauth_nonce']);

// アプリ向けログイン試行（login.php で形式検証済みのものだけが入っている）。
$oauthAttempt = $_SESSION['apple_oauth_attempt'] ?? null;
unset($_SESSION['apple_oauth_attempt']);

// 初回認証時にだけ返るユーザー情報（氏名）。2回目以降は送られてこない。
$appleUser = null;
if (isset($_POST['user']) && is_string($_POST['user'])) {
    $decodedUser = json_decode($_POST['user'], true);
    if (is_array($decodedUser)) {
        $appleUser = $decodedUser;
    }
}

// 認証コードをトークンに交換し、id_token を検証する
try {
    $tokenData = appleExchangeCode($config, $code);
    $claims = appleVerifyIdToken(
        (string)$tokenData['id_token'],
        (string)$config['services_id'],
        $expectedNonce
    );
} catch (Throwable $e) {
    error_log('Apple token/verify error: ' . $e->getMessage());
    http_response_code(502);
    showLoginError('Apple の認証情報を確認できませんでした。');
}

// 本人識別子は Apple の sub のみを使う。メールアドレスは識別子にしない
// （非公開リレーの場合があり、Google 側と同一メールでも別アカウントとして扱う）。
$appleSub = (string)$claims['sub'];
$appleEmail = isset($claims['email']) && is_string($claims['email']) ? trim($claims['email']) : '';

try {
    $pdo = getDbConnection();
    $pdo->beginTransaction();

    // 認証プロバイダ分離テーブルで Apple の identity を検索
    $stmt = $pdo->prepare(
        'SELECT user_id FROM auth_identities
         WHERE provider = :provider AND provider_sub = :sub
         LIMIT 1'
    );
    $stmt->execute([':provider' => 'apple', ':sub' => $appleSub]);
    $identity = $stmt->fetch();

    $isNewUser = false;

    if ($identity) {
        $userStmt = $pdo->prepare(
            'SELECT id, name, email, language FROM users WHERE id = :id LIMIT 1'
        );
        $userStmt->execute([':id' => (int)$identity['user_id']]);
        $existingUser = $userStmt->fetch();

        if (!$existingUser) {
            throw new RuntimeException('Linked user not found for Apple identity.');
        }

        $resolvedUserId = (int)$existingUser['id'];
        $userName = $existingUser['name'];
        $userEmail = $existingUser['email'];
        $userLang = $existingUser['language'];
    } else {
        $isNewUser = true;

        // 新規登録にはメールアドレスが必須（users.email が NOT NULL のため）。
        // Apple が返さなかった場合は作らずにやり直してもらう。
        if ($appleEmail === '') {
            $pdo->rollBack();
            http_response_code(401);
            showLoginError('Apple アカウントのメールアドレスを確認できませんでした。');
        }

        // 氏名は初回認証時にしか返らない。無い場合は既定の表示名を使う。
        $firstName = '';
        $lastName = '';
        if (is_array($appleUser) && isset($appleUser['name']) && is_array($appleUser['name'])) {
            $firstName = trim((string)($appleUser['name']['firstName'] ?? ''));
            $lastName = trim((string)($appleUser['name']['lastName'] ?? ''));
        }
        if ($lastName !== '' && $firstName !== '') {
            // 日本語の氏名は姓・名を連結し、それ以外はスペース区切りにする
            $hasMultibyte = preg_match('/[^\x00-\x7F]/', $lastName) === 1
                || preg_match('/[^\x00-\x7F]/', $firstName) === 1;
            $defaultName = $hasMultibyte
                ? $lastName . $firstName
                : $lastName . ' ' . $firstName;
        } elseif ($lastName !== '' || $firstName !== '') {
            $defaultName = $lastName . $firstName;
        } else {
            $defaultName = 'ゲストユーザー';
        }
        $defaultName = mb_substr($defaultName, 0, 100);

        $langCookie = (string)($_COOKIE['kobe_language'] ?? '');
        $defaultLanguage = in_array($langCookie, ['ja', 'zh-CN', 'ko', 'en'], true) ? $langCookie : 'ja';

        $insertStmt = $pdo->prepare(
            'INSERT INTO users (google_sub, name, email, language)
             VALUES (NULL, :name, :email, :language)'
        );
        $insertStmt->execute([
            ':name'     => $defaultName,
            ':email'    => $appleEmail,
            ':language' => $defaultLanguage,
        ]);

        $resolvedUserId = (int)$pdo->lastInsertId();

        $insertIdentity = $pdo->prepare(
            'INSERT INTO auth_identities (user_id, provider, provider_sub)
             VALUES (:uid, :provider, :sub)'
        );
        $insertIdentity->execute([
            ':uid'      => $resolvedUserId,
            ':provider' => 'apple',
            ':sub'      => $appleSub,
        ]);

        $userName = $defaultName;
        $userEmail = $appleEmail;
        $userLang = $defaultLanguage;
    }

    $pdo->commit();

    $returnTo = is_array($oauthAttempt) ? null : authReturnConsume();

    // 古いアカウントのセッション変数を完全にクリアしてから再生成
    $_SESSION = [];
    session_regenerate_id(true);

    // 全APIで参照できるよう統一して保存（Google ログインと同じ形式）
    $_SESSION['user_id'] = $resolvedUserId;
    $_SESSION['email']   = $userEmail;
    $_SESSION['user']    = [
        'id'        => $resolvedUserId,
        'google_id' => '',
        'apple_id'  => $appleSub,
        'name'      => $userName,
        'email'     => $userEmail,
        'language'  => $userLang,
        'picture'   => '',
    ];

    // アプリ向け: ワンタイムコードを発行し、深いリンクでアプリへ戻す
    // （Google ログインと同じ受け渡し。poll_exchange.php でも受け取れる）。
    if (is_array($oauthAttempt)) {
        $pdo->exec('DELETE FROM app_login_codes WHERE expires_at < UTC_TIMESTAMP()');

        $loginCode = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        $insertCode = $pdo->prepare(
            'INSERT INTO app_login_codes
                (token_hash, user_id, email, display_name, picture_url, language, attempt_id, attempt_secret_hash, expires_at, created_at)
             VALUES
                (:hash, :uid, :email, :name, :picture, :language, :attempt_id, :attempt_secret_hash, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 300 SECOND), UTC_TIMESTAMP())'
        );
        $insertCode->execute([
            ':hash'                => hash('sha256', $loginCode),
            ':uid'                 => $resolvedUserId,
            ':email'               => $userEmail,
            ':name'                => $userName,
            ':picture'             => '',
            ':language'            => $userLang,
            ':attempt_id'          => (string)$oauthAttempt['attempt_id'],
            ':attempt_secret_hash' => (string)$oauthAttempt['attempt_secret_hash'],
        ]);

        header('Cache-Control: no-store');
        header('Referrer-Policy: no-referrer');
        header('Location: mapriddle://auth?code=' . rawurlencode($loginCode), true, 302);

        exit;
    }

    // 初回登録時は案内バナー付き、既存ユーザーは通常マップへリダイレクト
    header('Location: ' . ($returnTo ?? ($isNewUser ? '/map.html?welcome=1' : '/map.html')));

    exit;

} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Apple login DB Error: ' . $e->getMessage());
    http_response_code(500);
    showLoginError('ログイン処理に失敗しました。');
}
