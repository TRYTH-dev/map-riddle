<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

function respondNotFound(): void {
    http_response_code(404);
    echo json_encode(['status' => 'error', 'message' => 'not found'], JSON_UNESCAPED_UNICODE);
    exit;
}

// G1. ホスト名ガード
$rawHost = strtolower(trim((string)($_SERVER['HTTP_HOST'] ?? '')));
$host = preg_replace('/:\d+$/', '', $rawHost) ?? '';
$allowedHosts = ['stage-map-riddle.zyuuuukak1n.dev', 'localhost', '127.0.0.1'];
if (!in_array($host, $allowedHosts, true)) {
    respondNotFound();
}

// POST のみ許可
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respondNotFound();
}

// G2. セッション解決（getSessionUserId と同順）
$rawUserId = $_SESSION['user']['id'] ?? $_SESSION['user_id'] ?? $_SESSION['id'] ?? null;
$userId = ($rawUserId !== null && $rawUserId !== '' && is_numeric($rawUserId) && (int)$rawUserId > 0)
    ? (int)$rawUserId
    : null;
if ($userId === null) {
    respondNotFound();
}

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();

    // DB からメールアドレスを再確認
    $stmtUser = $pdo->prepare('SELECT email FROM users WHERE id = :id LIMIT 1');
    $stmtUser->execute([':id' => $userId]);
    $userRow = $stmtUser->fetch();
    $email = strtolower(trim((string)($userRow['email'] ?? '')));
    if ($email !== 'tryth.dev@gmail.com') {
        respondNotFound();
    }

    // JSON ボディ検証
    $rawBody = file_get_contents('php://input');
    $body = json_decode($rawBody !== false ? $rawBody : '', true);
    $scope = is_array($body) && isset($body['scope']) && is_string($body['scope']) ? $body['scope'] : '';

    if (!in_array($scope, ['logs', 'badges', 'all'], true)) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'invalid request'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $deletedLogs = 0;
    $deletedBadges = 0;

    if ($scope === 'logs' || $scope === 'all') {
        $stmtLogs = $pdo->prepare('DELETE FROM quiz_logs WHERE user_id = :user_id');
        $stmtLogs->execute([':user_id' => $userId]);
        $deletedLogs = $stmtLogs->rowCount();
    }

    if ($scope === 'badges' || $scope === 'all') {
        $stmtBadges = $pdo->prepare('DELETE FROM user_badges WHERE user_id = :user_id');
        $stmtBadges->execute([':user_id' => $userId]);
        $deletedBadges = $stmtBadges->rowCount();
    }

    echo json_encode([
        'status' => 'ok',
        'scope' => $scope,
        'deleted_logs' => $deletedLogs,
        'deleted_badges' => $deletedBadges,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('debug_reset.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'internal server error'], JSON_UNESCAPED_UNICODE);
}
