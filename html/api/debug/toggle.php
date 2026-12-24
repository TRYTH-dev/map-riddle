<?php
declare(strict_types=1);

/**
 * デバッグモードの ON／OFF 切り替え（ステージング専用・入室記録済みアカウントのみ）。
 * 状態はサーバー側セッションに保持し、API リクエストごとにサーバーが判定する。
 */

require_once __DIR__ . '/../lib/debug_guard.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    debugNotFound();
}

[$pdo, $userId] = debugEndpointBoot();
debugRequireRegistered($pdo, $userId);

$body = debugJsonBody();
$on = isset($body['on']) ? (bool)$body['on'] : false;

if ($on) {
    $_SESSION['debug_mode_on'] = true;
    $_SESSION['debug_mode_user_id'] = $userId;
} else {
    $_SESSION['debug_mode_on'] = false;
    unset($_SESSION['debug_mode_user_id']);
}

debugAudit($pdo, $userId, $on ? 'toggle_on' : 'toggle_off', null, null);

echo json_encode([
    'status' => 'ok',
    'on'     => $on,
], JSON_UNESCAPED_UNICODE);
