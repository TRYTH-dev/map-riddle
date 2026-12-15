<?php
declare(strict_types=1);

if (!function_exists('resolveBadgeImagePath')) {
    /**
     * spots.badge_image_url が空の場合に、スポットIDに対応するデフォルト画像パスを返す
     */
    function resolveBadgeImagePath(int $spotId, ?string $dbImageUrl): string
    {
        if ($dbImageUrl !== null && trim($dbImageUrl) !== '') {
            return trim($dbImageUrl);
        }

        return sprintf('assets/badges/spot_%02d.png', $spotId);
    }
}

/**
 * スタンプ分類・地域メタデータ（html/api/data/stamp_meta.php）を読み込む
 *
 * @return array<int, array<string, mixed>>
 */
function spotMasterLoadMeta(): array
{
    static $cache = null;
    if ($cache !== null) {
        return $cache;
    }

    $metaFile = __DIR__ . '/../data/stamp_meta.php';
    if (!is_file($metaFile)) {
        $cache = [];
        return $cache;
    }

    $loaded = require $metaFile;
    $cache = is_array($loaded) ? $loaded : [];
    return $cache;
}

/**
 * spots テーブルに prefecture / city カラムが存在するか確認する（リクエスト内キャッシュ）
 */
function spotMasterHasGeoColumns(PDO $pdo): bool
{
    static $cache = [];
    $key = spl_object_id($pdo);
    if (array_key_exists($key, $cache)) {
        return $cache[$key];
    }

    $stmt = $pdo->query("
        SELECT COUNT(DISTINCT column_name)
        FROM information_schema.columns
        WHERE table_schema = DATABASE()
          AND table_name = 'spots'
          AND column_name IN ('prefecture', 'city')
    ");
    $count = (int)$stmt->fetchColumn();
    $cache[$key] = ($count === 2);
    return $cache[$key];
}

/**
 * DBのspotsレコードと stamp_meta をマージして統一フォーマットを返す
 *
 * @param array<string, mixed> $row
 * @param array<int, array<string, mixed>> $metaMap
 * @return array<string, mixed>
 */
function spotMasterMergeRow(array $row, array $metaMap, bool $hasGeo): array
{
    $id = (int)$row['id'];
    $meta = (isset($metaMap[$id]) && is_array($metaMap[$id])) ? $metaMap[$id] : null;

    $prefecture = '';
    if ($hasGeo && isset($row['prefecture']) && trim((string)$row['prefecture']) !== '') {
        $prefecture = trim((string)$row['prefecture']);
    } elseif ($meta !== null && isset($meta['prefecture'])) {
        $prefecture = (string)$meta['prefecture'];
    }

    $city = '';
    if ($hasGeo && isset($row['city']) && trim((string)$row['city']) !== '') {
        $city = trim((string)$row['city']);
    } elseif ($meta !== null && isset($meta['city'])) {
        $city = (string)$meta['city'];
    }

    $stampCategoryId = ($meta !== null && isset($meta['stamp_category_id']) && $meta['stamp_category_id'] !== null)
        ? (int)$meta['stamp_category_id']
        : null;

    $stampCategory = ($meta !== null && isset($meta['stamp_category']) && $meta['stamp_category'] !== null && (string)$meta['stamp_category'] !== '')
        ? (string)$meta['stamp_category']
        : null;

    $shortArea = ($meta !== null && isset($meta['short_area']) && (string)$meta['short_area'] !== '')
        ? (string)$meta['short_area']
        : $city;

    $icon = ($meta !== null && isset($meta['icon']) && (string)$meta['icon'] !== '')
        ? (string)$meta['icon']
        : '🏅';

    $tags = ($meta !== null && isset($meta['tags']))
        ? (string)$meta['tags']
        : '';

    return [
        'id'                => $id,
        'name'              => (string)($row['name'] ?? ''),
        'description'       => (string)($row['description'] ?? ''),
        'category'          => (string)($row['category'] ?? ''),
        'latitude'          => (float)$row['latitude'],
        'longitude'         => (float)$row['longitude'],
        'checkin_radius_m'  => (int)($row['checkin_radius_m'] ?? 50),
        'badge_name'        => (string)($row['badge_name'] ?? ''),
        'badge_image_path'  => resolveBadgeImagePath($id, isset($row['badge_image_url']) ? (string)$row['badge_image_url'] : null),
        'stamp_category_id' => $stampCategoryId,
        'stamp_category'    => $stampCategory,
        'short_area'        => $shortArea,
        'icon'              => $icon,
        'tags'              => $tags,
        'prefecture'        => $prefecture,
        'city'              => $city,
    ];
}

/**
 * spots テーブルの全件を取得し、stamp_meta をマージして返す
 *
 * @return array<int, array<string, mixed>>
 */
function fetchSpotsMaster(PDO $pdo): array
{
    $hasGeo = spotMasterHasGeoColumns($pdo);
    $metaMap = spotMasterLoadMeta();
    $geoSelect = $hasGeo ? ', prefecture, city' : '';

    $stmt = $pdo->query("
        SELECT
            id,
            name,
            description,
            category,
            latitude,
            longitude,
            checkin_radius_m,
            badge_name,
            badge_image_url{$geoSelect}
        FROM spots
        ORDER BY id ASC
    ");
    $rows = $stmt->fetchAll();

    $result = [];
    foreach ($rows as $row) {
        $result[] = spotMasterMergeRow($row, $metaMap, $hasGeo);
    }

    return $result;
}
