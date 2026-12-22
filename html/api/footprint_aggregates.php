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

function footprintError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function validFootprintDate($date): bool
{
    if (!is_string($date) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $date, $parts)) {
        return false;
    }
    return checkdate((int)$parts[2], (int)$parts[3], (int)$parts[1]);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    footprintError(405, 'method not allowed');
}

try {
    require_once __DIR__ . '/lib/bootstrap.php';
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
        footprintError(401, 'login required');
    }

    $body = json_decode((string)file_get_contents('php://input'));
    if (!is_object($body)) {
        footprintError(400, 'invalid payload');
    }
    $daily = property_exists($body, 'daily') ? $body->daily : [];
    $cells = property_exists($body, 'cells') ? $body->cells : [];
    if (!is_array($daily) || count($daily) > 400 || !is_array($cells) || count($cells) > 20000) {
        footprintError(400, 'invalid payload');
    }

    foreach ($daily as $day) {
        $distance = $day->distance_m ?? null;
        if (!validFootprintDate($day->date ?? null) || !is_numeric($distance) ||
            !is_finite((float)$distance) || $distance < 0 || $distance > 1000000) {
            footprintError(400, 'invalid payload');
        }
    }
    foreach ($cells as $visit) {
        if (!is_string($visit->cell ?? null) ||
            !preg_match('/^[0-9bcdefghjkmnpqrstuvwxyz]{1,12}$/D', $visit->cell) ||
            !validFootprintDate($visit->first_date ?? null) ||
            !validFootprintDate($visit->last_date ?? null) ||
            $visit->first_date > $visit->last_date) {
            footprintError(400, 'invalid payload');
        }
    }

    require_once __DIR__ . '/config/db.php';
    require_once __DIR__ . '/lib/progress.php';
    require_once __DIR__ . '/lib/bonus.php';
    $pdo = getDbConnection();
    $pdo->beginTransaction();

    $saveDay = $pdo->prepare(
        'INSERT INTO user_daily_distances (user_id, date, distance_m) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE distance_m = VALUES(distance_m)'
    );
    foreach ($daily as $day) {
        $saveDay->execute([$userId, $day->date, (float)$day->distance_m]);
    }

    $saveCell = $pdo->prepare(
        'INSERT INTO user_visited_cells (user_id, cell, first_date, last_date) VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE first_date = LEAST(first_date, VALUES(first_date)),
                                 last_date = GREATEST(last_date, VALUES(last_date))'
    );
    foreach ($cells as $visit) {
        $saveCell->execute([$userId, $visit->cell, $visit->first_date, $visit->last_date]);
    }

    $bonuses = [];
    foreach ($daily as $day) {
        foreach (bonusEvaluateDailyDistance($pdo, $userId, (string)$day->date, (float)$day->distance_m) as $bonus) {
            $bonuses[] = $bonus;
        }
    }
    $pdo->commit();

    echo json_encode([
        'status' => 'ok',
        'daily_saved' => count($daily),
        'bonuses' => $bonuses,
        'cells_saved' => count($cells),
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[footprint_aggregates] ' . $e->getMessage());
    footprintError(500, 'failed to save aggregates');
}
