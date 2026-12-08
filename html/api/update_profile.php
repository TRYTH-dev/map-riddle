<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'method not allowed'], JSON_UNESCAPED_UNICODE);
    exit;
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

$rawBody = file_get_contents('php://input');
$body = json_decode($rawBody !== false ? $rawBody : '', true);
if (!is_array($body) || !array_key_exists('name', $body) || !is_string($body['name'])) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'invalid name'], JSON_UNESCAPED_UNICODE);
    exit;
}

$rawName = $body['name'];

// 制御文字・改行の混入を禁止
if (preg_match('/[\x00-\x1F\x7F]/u', $rawName) === 1) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'control characters are not allowed'], JSON_UNESCAPED_UNICODE);
    exit;
}

// 前後の半角・全角空白を除去
$name = preg_replace('/^[\s\x{3000}]+|[\s\x{3000}]+$/u', '', $rawName);
if ($name === null || $name === '') {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'name is required'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (mb_strlen($name, 'UTF-8') > 50) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'name must be 50 characters or fewer'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare('UPDATE users SET name = :name WHERE id = :id');
    $stmt->execute([
        ':name' => $name,
        ':id' => $userId,
    ]);

    if (isset($_SESSION['user']) && is_array($_SESSION['user'])) {
        $_SESSION['user']['name'] = $name;
    }

    echo json_encode([
        'status' => 'ok',
        'name' => $name,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('update_profile.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'failed to update profile'], JSON_UNESCAPED_UNICODE);
}
