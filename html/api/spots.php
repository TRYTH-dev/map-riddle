<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/spot_master.php';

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

    $conditions = [];
    $params = [];

    if ($bboxRaw !== '') {
        $parts = array_map('trim', explode(',', $bboxRaw));
        if (count($parts) === 4 && is_numeric($parts[0]) && is_numeric($parts[1]) && is_numeric($parts[2]) && is_numeric($parts[3])) {
            $conditions[] = 's.longitude BETWEEN :west AND :east';
            $conditions[] = 's.latitude BETWEEN :south AND :north';
            $params[':west'] = (float)$parts[0];
            $params[':south'] = (float)$parts[1];
            $params[':east'] = (float)$parts[2];
            $params[':north'] = (float)$parts[3];
        }
    }

    $hasGeo = spotMasterHasGeoColumns($pdo);
    $hasWiki = spotMasterHasWikiEnrichmentsTable($pdo);
    $geoSelect = $hasGeo ? ', s.prefecture, s.city' : '';
    $wikiSelect = $hasWiki
        ? ', swe.status AS wiki_status, swe.wiki_title, swe.wiki_extract, swe.wiki_url, swe.wiki_thumbnail_url, swe.fetched_at AS wiki_fetched_at'
        : '';
    $wikiJoin = $hasWiki
        ? " LEFT JOIN spot_wiki_enrichments swe ON swe.spot_id = s.id AND swe.status = 'fetched'"
        : '';
    $whereSql = count($conditions) > 0 ? ' WHERE ' . implode(' AND ', $conditions) : '';

    $sql = 'SELECT s.id, s.name, s.description, s.category, s.latitude, s.longitude, s.checkin_radius_m, s.badge_name, s.badge_image_url'
        . $geoSelect
        . $wikiSelect
        . ' FROM spots s'
        . $wikiJoin
        . $whereSql
        . ' ORDER BY s.id ASC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $metaMap = spotMasterLoadMeta();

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
        $merged = spotMasterMergeRow($row, $metaMap, $hasGeo);

        if ($q !== '') {
            $haystack = $merged['name'] . ' ' . $merged['prefecture'] . ' ' . $merged['city'] . ' ' . $merged['tags'];
            $matched = function_exists('mb_stripos')
                ? (mb_stripos($haystack, $q, 0, 'UTF-8') !== false)
                : (stripos($haystack, $q) !== false);
            if (!$matched) {
                continue;
            }
        }

        $spotId = $merged['id'];
        $lat = $merged['latitude'];
        $lng = $merged['longitude'];
        $distanceM = $hasUserPos
            ? round(haversineMeters((float)$userLat, (float)$userLng, $lat, $lng), 1)
            : null;

        $wikiFields = spotMasterExtractWikiFields($row, $hasWiki);

        $spots[] = [
            'spot_id'            => $spotId,
            'name'               => $merged['name'],
            'description'        => $merged['description'],
            'category'           => $merged['category'],
            'latitude'           => $lat,
            'longitude'          => $lng,
            'allowed_radius_m'   => $merged['checkin_radius_m'],
            'distance_m'         => $distanceM,
            'is_acquired'        => isset($acquiredSpotIds[$spotId]),
            'badge_name'         => $merged['badge_name'],
            'badge_image_path'   => $merged['badge_image_path'],
            'prefecture'         => $merged['prefecture'],
            'city'               => $merged['city'],
            'tags'               => $merged['tags'],
            'wiki_title'         => $wikiFields['wiki_title'],
            'wiki_extract'       => $wikiFields['wiki_extract'],
            'wiki_url'           => $wikiFields['wiki_url'],
            'wiki_thumbnail_url' => $wikiFields['wiki_thumbnail_url'],
            'wiki_fetched_at'    => $wikiFields['wiki_fetched_at'],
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
