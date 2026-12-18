<?php
declare(strict_types=1);

/**
 * デバッグモード入室（ステージング専用）。
 *
 * - 記録済みアカウント: パスワード不要でそのまま ON にする（2026-12-18 決定 Q2）。
 * - 未記録アカウント: チーム共有パスワード（環境変数 DEBUG_MODE_PASSWORD_HASH の
 *   ハッシュと password_verify で照合）を検証し、成功したら debug_users に記録して ON にする。
 * - パスワード未設定（env が空）の環境では入室不可（fail-closed）。
 */

require_once __DIR__ . '/../lib/debug_guard.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    debugNotFound();
}

[$pdo, $userId] = debugEndpointBoot();

// 記録済みならパスワードなしで再入室できる。
if (debugIsRegistered($pdo, $userId)) {
    $_SESSION['debug_mode_on'] = true;
    $_SESSION['debug_mode_user_id'] = $userId;
    debugAudit($pdo, $userId, 'auth_reentry', null, null);
    echo json_encode([
        'status'     => 'ok',
        'registered' => true,
        'on'         => true,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// パスワード試行回数の簡易制限（同一セッションで5回失敗したら以降は拒否）。
$failures = (int)($_SESSION['debug_auth_failures'] ?? 0);
if ($failures >= 5) {
    http_response_code(429);
    echo json_encode(['status' => 'error', 'message' => 'パスワードの試行回数が上限に達しました'], JSON_UNESCAPED_UNICODE);
    exit;
}

$hash = debugPasswordHash();
if ($hash === '') {
    http_response_code(503);
    echo json_encode([
        'status'  => 'error',
        'message' => 'デバッグパスワードが未設定です（サーバー環境変数 DEBUG_MODE_PASSWORD_HASH）',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$body = debugJsonBody();
$password = isset($body['password']) && is_string($body['password']) ? $body['password'] : '';

if ($password === '' || !password_verify($password, $hash)) {
    $_SESSION['debug_auth_failures'] = $failures + 1;
    debugAudit($pdo, $userId, 'auth_failed', null, null);
    http_response_code(403);
    echo json_encode(['status' => 'error', 'message' => 'パスワードが違います'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $stmt = $pdo->prepare('
        INSERT INTO debug_users (user_id, granted_by_note)
        VALUES (:user_id, :note)
        ON DUPLICATE KEY UPDATE user_id = user_id
    ');
    $stmt->execute([':user_id' => $userId, ':note' => 'password_auth']);
} catch (Throwable $e) {
    error_log('debug auth register failed: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => '入室記録の保存に失敗しました'], JSON_UNESCAPED_UNICODE);
    exit;
}

$_SESSION['debug_auth_failures'] = 0;
$_SESSION['debug_mode_on'] = true;
$_SESSION['debug_mode_user_id'] = $userId;
debugAudit($pdo, $userId, 'auth_grant', null, null);

echo json_encode([
    'status'     => 'ok',
    'registered' => true,
    'on'         => true,
], JSON_UNESCAPED_UNICODE);
