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

function announcementReadError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    announcementReadError(405, 'method not allowed');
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
        announcementReadError(401, 'login required');
    }

    $body = json_decode((string)file_get_contents('php://input'));
    if (!is_object($body)) {
        announcementReadError(400, 'invalid payload');
    }
    $announcementId = $body->announcement_id ?? null;
    if (!is_int($announcementId) || $announcementId <= 0) {
        announcementReadError(400, 'invalid announcement_id');
    }

    require_once __DIR__ . '/../config/db.php';
    $pdo = getDbConnection();
    $stmt = $pdo->prepare("SELECT id FROM announcements WHERE id = ? AND status = 'published'");
    $stmt->execute([$announcementId]);
    if ($stmt->fetchColumn() === false) {
        announcementReadError(404, 'announcement not found');
    }

    $stmt = $pdo->prepare('INSERT IGNORE INTO announcement_reads (announcement_id, user_id) VALUES (?, ?)');
    $stmt->execute([$announcementId, $userId]);

    echo json_encode(['status' => 'ok'], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('[announcements/read] ' . $e->getMessage());
    announcementReadError(500, 'internal server error');
}
