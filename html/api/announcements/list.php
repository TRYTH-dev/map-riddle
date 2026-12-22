<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function announcementListError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    announcementListError(405, 'method not allowed');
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
        announcementListError(401, 'login required');
    }

    require_once __DIR__ . '/../config/db.php';
    $pdo = getDbConnection();
    $stmt = $pdo->prepare(
        "SELECT a.id, a.type, a.title, a.body, a.link_type, a.link_value,
                a.is_popup, a.priority, a.starts_at, a.ends_at,
                (r.user_id IS NOT NULL) AS is_read, a.created_at
         FROM announcements a
         LEFT JOIN announcement_reads r ON r.announcement_id = a.id AND r.user_id = ?
         WHERE a.status = 'published'
           AND (a.starts_at IS NULL OR a.starts_at <= NOW())
           AND (a.ends_at IS NULL OR a.ends_at >= NOW())
         ORDER BY a.is_popup DESC, a.priority DESC, a.id DESC
         LIMIT 50"
    );
    $stmt->execute([$userId]);

    $announcements = [];
    $unreadCount = 0;
    while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
        $row['id'] = (int)$row['id'];
        $row['priority'] = (int)$row['priority'];
        $row['is_popup'] = (bool)$row['is_popup'];
        $row['is_read'] = (bool)$row['is_read'];
        if (!$row['is_read']) {
            $unreadCount++;
        }
        $announcements[] = $row;
    }

    echo json_encode([
        'status' => 'ok',
        'announcements' => $announcements,
        'unread_count' => $unreadCount,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('[announcements/list] ' . $e->getMessage());
    announcementListError(500, 'internal server error');
}
