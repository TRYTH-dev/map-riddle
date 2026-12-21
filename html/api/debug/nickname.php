<?php
declare(strict_types=1);

/**
 * ニックネーム変更（ステージング専用・デバッグ ON 必須・対象は自分のみ）。
 */

require_once __DIR__ . '/../lib/debug_guard.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    debugNotFound();
}

[$pdo, $userId] = debugEndpointBoot();
debugRequireOn($pdo, $userId);

$body = debugJsonBody();
$rawNickname = is_string($body['nickname'] ?? null) ? $body['nickname'] : '';

try {
    // トリム前に改行などの制御文字を拒否する。
    if (preg_match('/[\x00-\x1F\x7F]/u', $rawNickname) === 1) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => '制御文字は使用できません'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $nickname = preg_replace('/^[\s\x{3000}]+|[\s\x{3000}]+$/u', '', $rawNickname);
    if ($nickname === null || $nickname === '') {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'ニックネームを入力してください'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    if (mb_strlen($nickname, 'UTF-8') > 20) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'ニックネームは20文字以内です'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmt = $pdo->prepare('SELECT nickname FROM users WHERE id = :user_id');
    $stmt->execute([':user_id' => $userId]);
    $oldNickname = $stmt->fetchColumn();

    $stmt = $pdo->prepare('UPDATE users SET nickname = :nickname WHERE id = :user_id');
    $stmt->execute([':nickname' => $nickname, ':user_id' => $userId]);
    debugAudit($pdo, $userId, 'change_nickname', null, ['old' => $oldNickname, 'new' => $nickname]);

    echo json_encode(['status' => 'ok', 'nickname' => $nickname], JSON_UNESCAPED_UNICODE);
    exit;
} catch (Throwable $e) {
    error_log('debug nickname.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'internal server error'], JSON_UNESCAPED_UNICODE);
}
