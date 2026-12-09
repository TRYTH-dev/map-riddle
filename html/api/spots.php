<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';

function haversineMeters(float $lat1, float $lng1, float $lat2, float $lng2): float {
    $earthRadiusM = 6371000.0;
    $dLat = deg2rad($lat2 - $lat1);
    $dLng = deg2rad($lng2 - $lng1);
    $a = sin($dLat / 2) ** 2
        + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
    return $earthRadiusM * 2 * asin(min(1.0, sqrt($a)));
}

try {
    $pdo = getDbConnection();

    $q = trim((string)($_GET['q'] ?? ''));
    $bboxRaw = trim((string)($_GET['bbox'] ?? ''));
    $userLat = filter_input(INPUT_GET, 'user_lat', FILTER_VALIDATE_FLOAT);
    $userLng = filter_input(INPUT_GET, 'user_lng', FILTER_VALIDATE_FLOAT);
    $hasUserPos = ($userLat !== false && $userLat !== null && $userLng !== false && $userLng !== null);

    // map.js 側は id 1〜39 を kobeSpots として既に描画しているため、二重ピンを防ぐ目的で id > 39 のみ返す
    $conditions = ['id > 39'];
    $params = [];

    if ($bboxRaw !== '') {
        $parts = array_map('trim', explode(',', $bboxRaw));
        if (count($parts) === 4 && is_numeric($parts[0]) && is_numeric($parts[1]) && is_numeric($parts[2]) && is_numeric($parts[3])) {
            $conditions[] = 'longitude BETWEEN :west AND :east';
            $conditions[] = 'latitude BETWEEN :south AND :north';
            $params[':west'] = (float)$parts[0];
            $params[':south'] = (float)$parts[1];
            $params[':east'] = (float)$parts[2];
            $params[':north'] = (float)$parts[3];
        }
    }

    if ($q !== '') {
        $conditions[] = 'name LIKE :q';
        $params[':q'] = '%' . $q . '%';
    }

    $sql = 'SELECT id, name, category, latitude, longitude, checkin_radius_m FROM spots WHERE '
        . implode(' AND ', $conditions)
        . ' ORDER BY id ASC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    // ログインユーザーの獲得済みバッジ（spot_id）を取得
    $acquiredSpotIds = [];
    $rawUserId = $_SESSION['user']['id'] ?? $_SESSION['user_id'] ?? $_SESSION['id'] ?? null;
    if ($rawUserId !== null) {
        $stmtAcquired = $pdo->prepare(
            'SELECT spot_id FROM user_badges WHERE user_id = :user_id'
        );
        $stmtAcquired->execute([':user_id' => (int)$rawUserId]);
        foreach ($stmtAcquired->fetchAll(PDO::FETCH_COLUMN) as $acquiredId) {
            $acquiredSpotIds[(int)$acquiredId] = true;
        }
    }

    $spots = [];
    foreach ($rows as $row) {
        $spotId = (int)$row['id'];
        $lat = (float)$row['latitude'];
        $lng = (float)$row['longitude'];
        $distanceM = $hasUserPos
            ? round(haversineMeters((float)$userLat, (float)$userLng, $lat, $lng), 1)
            : null;

        $spots[] = [
            'spot_id' => $spotId,
            'name' => $row['name'],
            'category' => (string)($row['category'] ?? ''),
            'latitude' => $lat,
            'longitude' => $lng,
            'allowed_radius_m' => (int)($row['checkin_radius_m'] ?? 50),
            'distance_m' => $distanceM,
            'is_acquired' => isset($acquiredSpotIds[$spotId]),
        ];
    }

    echo json_encode([
        'status' => 'success',
        'count' => count($spots),
        'spots' => $spots,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('spots.php error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'spots' => [],
    ], JSON_UNESCAPED_UNICODE);
}
