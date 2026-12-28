<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

$rawUserId = $_SESSION['user']['id'] ?? $_SESSION['user_id'] ?? $_SESSION['id'] ?? null;
$userId = ($rawUserId !== null && $rawUserId !== '' && is_numeric($rawUserId) && (int)$rawUserId > 0)
    ? (int)$rawUserId
    : null;

if ($userId === null) {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'message' => 'login required'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $stmt = $pdo->prepare('SELECT nickname FROM users WHERE id = :id');
        $stmt->execute([':id' => $userId]);
        $nickname = $stmt->fetchColumn();
        echo json_encode([
            'status' => 'ok',
            'nickname' => ($nickname === false || $nickname === null || $nickname === '') ? null : (string)$nickname,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['status' => 'error', 'message' => 'method not allowed'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $rawBody = file_get_contents('php://input');
    $body = json_decode($rawBody !== false ? $rawBody : '', true);
    if (!is_array($body) || !array_key_exists('nickname', $body) || !is_string($body['nickname'])) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'invalid nickname'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $rawNickname = $body['nickname'];
    if (preg_match('/[\x00-\x1F\x7F]/u', $rawNickname) === 1) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'control characters are not allowed'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $nickname = preg_replace('/^[\s\x{3000}]+|[\s\x{3000}]+$/u', '', $rawNickname);
    if ($nickname === null || $nickname === '') {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'nickname is required'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if (mb_strlen($nickname, 'UTF-8') > 20) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'nickname must be 20 characters or fewer'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // Check the previous nickname before assigning it so later ranking edits stay independent.
    $stmt = $pdo->prepare("UPDATE users
        SET name = CASE
            WHEN BINARY name = 'ゲストユーザー' AND (nickname IS NULL OR nickname = '') THEN :display_name
            ELSE name
        END,
        nickname = :nickname
        WHERE id = :id");
    $stmt->execute([':display_name' => $nickname, ':nickname' => $nickname, ':id' => $userId]);

    echo json_encode(['status' => 'ok', 'nickname' => $nickname], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('ranking_nickname.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'internal server error'], JSON_UNESCAPED_UNICODE);
}
