<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function registerTokenError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    registerTokenError(405, 'method not allowed');
}

try {
    require_once __DIR__ . '/../lib/bootstrap.php';
    startApiSession();

    $userId = null;
    foreach ([
        $_SESSION['user']['id'] ?? null,
        $_SESSION['user_id'] ?? null,
        $_SESSION['id'] ?? null,
    ] as $candidateUserId) {
        if (is_numeric($candidateUserId) && (int)$candidateUserId > 0) {
            $userId = (int)$candidateUserId;
            break;
        }
    }
    if ($userId === null) {
        registerTokenError(401, 'login required');
    }

    $body = json_decode((string)file_get_contents('php://input'));
    if (!is_object($body)) {
        registerTokenError(400, 'invalid payload');
    }
    require_once __DIR__ . '/../lib/push_tokens.php';
    if (!pushTokenIsValid($body->token ?? null)) {
        registerTokenError(400, 'invalid token');
    }
    if (!in_array($body->platform ?? null, ['ios', 'android'], true)) {
        registerTokenError(400, 'invalid platform');
    }
    if (property_exists($body, 'device_name') &&
        (!is_string($body->device_name) || !preg_match('/^.{0,128}$/usD', $body->device_name))) {
        registerTokenError(400, 'invalid device_name');
    }

    require_once __DIR__ . '/../config/db.php';
    $pdo = getDbConnection();
    pushTokenRegister($pdo, $userId, $body->token, $body->platform, $body->device_name ?? null);

    echo json_encode(['status' => 'ok'], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('[notifications/register_token] ' . $e->getMessage());
    registerTokenError(500, 'internal server error');
}
