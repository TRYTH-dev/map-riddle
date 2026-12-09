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

// POST のみ許可（以外は存在を匂わせないため 404）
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
    $action = is_array($body) && isset($body['action']) && is_string($body['action']) ? $body['action'] : '';
    $rawSpotId = is_array($body) && isset($body['spot_id']) ? $body['spot_id'] : null;

    if (
        !in_array($action, ['grant', 'revoke'], true) ||
        $rawSpotId === null ||
        $rawSpotId === '' ||
        !is_numeric($rawSpotId) ||
        (int)$rawSpotId <= 0 ||
        (string)(int)$rawSpotId !== trim((string)$rawSpotId)
    ) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'invalid request'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $spotId = (int)$rawSpotId;

    // spots テーブルに存在するか確認
    $stmtSpot = $pdo->prepare('SELECT id FROM spots WHERE id = :spot_id LIMIT 1');
    $stmtSpot->execute([':spot_id' => $spotId]);
    if (!$stmtSpot->fetch()) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'invalid request'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($action === 'grant') {
        $stmtGrant = $pdo->prepare('INSERT IGNORE INTO user_badges (user_id, spot_id) VALUES (:user_id, :spot_id)');
        $stmtGrant->execute([':user_id' => $userId, ':spot_id' => $spotId]);
    } else {
        $stmtRevoke = $pdo->prepare('DELETE FROM user_badges WHERE user_id = :user_id AND spot_id = :spot_id');
        $stmtRevoke->execute([':user_id' => $userId, ':spot_id' => $spotId]);
    }

    // 実行後の所持状態を再確認
    $stmtCheck = $pdo->prepare('SELECT COUNT(*) FROM user_badges WHERE user_id = :user_id AND spot_id = :spot_id');
    $stmtCheck->execute([':user_id' => $userId, ':spot_id' => $spotId]);
    $acquired = ((int)$stmtCheck->fetchColumn()) > 0;

    echo json_encode([
        'status' => 'ok',
        'action' => $action,
        'spot_id' => $spotId,
        'acquired' => $acquired,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('debug_badges.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'internal server error'], JSON_UNESCAPED_UNICODE);
}
