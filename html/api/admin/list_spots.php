<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

require_once dirname(__DIR__) . '/config/db.php';
require_once dirname(__DIR__) . '/lib/admin_guard.php';

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? '')) !== 'GET') {
    spotAdminNotFound();
}

$pdo = getDbConnection();
requireSpotAdminUser($pdo);

try {
    $stmt = $pdo->query('
        SELECT
            s.id,
            s.name,
            s.category,
            s.prefecture,
            s.city,
            s.latitude,
            s.longitude,
            s.badge_image_url,
            COALESCE(q.quiz_count, 0) AS quiz_count,
            COALESCE(ub.badge_user_count, 0) AS badge_user_count
        FROM spots s
        LEFT JOIN (
            SELECT spot_id, COUNT(*) AS quiz_count
            FROM quizzes
            GROUP BY spot_id
        ) q ON q.spot_id = s.id
        LEFT JOIN (
            SELECT spot_id, COUNT(*) AS badge_user_count
            FROM user_badges
            GROUP BY spot_id
        ) ub ON ub.spot_id = s.id
        ORDER BY s.id ASC
    ');

    $rows = $stmt->fetchAll();
    $spots = [];
    foreach ($rows as $row) {
        $spots[] = [
            'id'               => (int)$row['id'],
            'name'             => (string)($row['name'] ?? ''),
            'category'         => (string)($row['category'] ?? ''),
            'prefecture'       => (string)($row['prefecture'] ?? ''),
            'city'             => (string)($row['city'] ?? ''),
            'latitude'         => $row['latitude'] !== null ? (string)$row['latitude'] : '',
            'longitude'        => $row['longitude'] !== null ? (string)$row['longitude'] : '',
            'badge_image_url'  => (string)($row['badge_image_url'] ?? ''),
            'quiz_count'       => (int)($row['quiz_count'] ?? 0),
            'badge_user_count' => (int)($row['badge_user_count'] ?? 0),
        ];
    }

    http_response_code(200);
    echo json_encode([
        'status' => 'ok',
        'spots'  => $spots,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('list_spots.php error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'スポット一覧の取得に失敗しました。',
    ], JSON_UNESCAPED_UNICODE);
}
