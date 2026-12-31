<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/progress.php';

try {
    $pdo = getDbConnection();
    $userId = progressResolveSessionUserId($pdo);

    if ($userId === null) {
        $cells = [];
    try {
        $stmtCells = $pdo->prepare(
            'SELECT cell, first_date, last_date FROM user_visited_cells WHERE user_id = :user_id'
        );
        $stmtCells->execute([':user_id' => $userId]);
        foreach ($stmtCells->fetchAll() as $row) {
            $cells[] = [
                'cell' => (string)$row['cell'],
                'first_date' => (string)$row['first_date'],
                'last_date' => (string)$row['last_date'],
            ];
        }
    } catch (Throwable $e) {
        error_log('footprint_summary cells error: ' . $e->getMessage());
    }

    echo json_encode(['status' => 'guest', 'logged_in' => false], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $today = date('Y-m-d');
    $monday = date('Y-m-d', strtotime('monday this week'));

    $stmt = $pdo->prepare(
        'SELECT COALESCE(SUM(CASE WHEN date = :today THEN distance_m ELSE 0 END), 0) AS today_m,
                COALESCE(SUM(CASE WHEN date >= :monday THEN distance_m ELSE 0 END), 0) AS week_m,
                COALESCE(SUM(distance_m), 0) AS total_m
           FROM user_daily_distances
          WHERE user_id = :user_id'
    );
    $stmt->execute([':today' => $today, ':monday' => $monday, ':user_id' => $userId]);
    $distance = $stmt->fetch() ?: ['today_m' => 0, 'week_m' => 0, 'total_m' => 0];

    $todaySteps = 0;
    $weekSteps = 0;
    $totalSteps = 0;
    try {
        $stmtSteps = $pdo->prepare(
            'SELECT COALESCE(SUM(CASE WHEN step_date = :today THEN steps ELSE 0 END), 0) AS today_steps,
                    COALESCE(SUM(CASE WHEN step_date >= :monday THEN steps ELSE 0 END), 0) AS week_steps,
                    COALESCE(SUM(steps), 0) AS total_steps
               FROM user_steps_daily
              WHERE user_id = :user_id'
        );
        $stmtSteps->execute([':today' => $today, ':monday' => $monday, ':user_id' => $userId]);
        $steps = $stmtSteps->fetch();
        if ($steps) {
            $todaySteps = (int)$steps['today_steps'];
            $weekSteps = (int)$steps['week_steps'];
            $totalSteps = (int)$steps['total_steps'];
        }
    } catch (Throwable $e) {
        error_log('footprint_summary steps error: ' . $e->getMessage());
    }

    $response = [
        'status' => 'success',
        'logged_in' => true,
        'today_distance_m' => (float)$distance['today_m'],
        'week_distance_m' => (float)$distance['week_m'],
        'total_distance_m' => (float)$distance['total_m'],
        'today_steps' => $todaySteps,
        'week_steps' => $weekSteps,
        'total_steps' => $totalSteps,
        'cells' => $cells,
    ];

    $from = $_GET['from'] ?? null;
    $to = $_GET['to'] ?? null;
    $validDate = static function ($value): bool {
        return is_string($value)
            && preg_match('/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/D', $value, $parts)
            && checkdate((int)$parts[2], (int)$parts[3], (int)$parts[1]);
    };
    if ($validDate($from) && $validDate($to) && $from <= $to) {
        try {
            $params = [':user_id' => $userId, ':from' => $from, ':to' => $to];
            $stmtPeriodSteps = $pdo->prepare(
                'SELECT COALESCE(SUM(steps), 0) FROM user_steps_daily
                  WHERE user_id = :user_id AND step_date BETWEEN :from AND :to'
            );
            $stmtPeriodSteps->execute($params);
            $periodSteps = $stmtPeriodSteps->fetchColumn();

            $stmtPeriodDistance = $pdo->prepare(
                'SELECT COALESCE(SUM(distance_m), 0) FROM user_daily_distances
                  WHERE user_id = :user_id AND date BETWEEN :from AND :to'
            );
            $stmtPeriodDistance->execute($params);
            $periodDistance = $stmtPeriodDistance->fetchColumn();
            if ($periodSteps !== false && $periodDistance !== false) {
                $response['period_steps'] = (int)$periodSteps;
                $response['period_distance_m'] = (float)$periodDistance;
            }
        } catch (Throwable $e) {
            error_log('footprint_summary period error: ' . $e->getMessage());
        }
    }

    echo json_encode($response, JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('footprint_summary error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => '足あと取得エラー'], JSON_UNESCAPED_UNICODE);
}
