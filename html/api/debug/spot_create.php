<?php
declare(strict_types=1);

/**
 * スポットの新規追加（ステージング専用・デバッグ ON 必須）。
 * 管理画面の create_spot.php と同じカラム構成で spots に 1 行追加する。
 * バッジ画像のアップロードは行わない（badge_image_url は空文字、badge テーブルへは書かない）。
 * 追加は debug_audit_log（spot_create）に記録する。
 */

require_once __DIR__ . '/../lib/debug_guard.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    debugNotFound();
}

[$pdo, $userId] = debugEndpointBoot();
debugRequireOn($pdo, $userId);

function spotCreateFail(string $message, int $httpStatus = 400): void
{
    http_response_code($httpStatus);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function spotCreateStrLen(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

function spotCreateSubstr(string $value, int $length): string
{
    return function_exists('mb_substr') ? mb_substr($value, 0, $length, 'UTF-8') : substr($value, 0, $length);
}

/**
 * 必須の文字列項目（trim 後に 1〜$max 文字）を取り出す。
 *
 * @param array<string, mixed> $body
 */
function spotCreateRequiredString(array $body, string $key, string $label, int $max): string
{
    $value = isset($body[$key]) && is_string($body[$key]) ? trim($body[$key]) : '';
    if ($value === '' || spotCreateStrLen($value) > $max) {
        spotCreateFail($label . 'は1〜' . $max . '文字で指定してください');
    }
    return $value;
}

$body = debugJsonBody();

$name       = spotCreateRequiredString($body, 'name', 'スポット名', 100);
$category   = spotCreateRequiredString($body, 'category', 'カテゴリ', 50);
$prefecture = spotCreateRequiredString($body, 'prefecture', '都道府県', 20);
$city       = spotCreateRequiredString($body, 'city', '市区町村', 50);

if (!isset($body['latitude'], $body['longitude']) || !is_numeric($body['latitude']) || !is_numeric($body['longitude'])) {
    spotCreateFail('座標は数値で指定してください');
}
$lat = (float)$body['latitude'];
$lng = (float)$body['longitude'];
if (!is_finite($lat) || !is_finite($lng) || $lat < -90.0 || $lat > 90.0 || $lng < -180.0 || $lng > 180.0) {
    spotCreateFail('座標が範囲外です');
}

$description = '';
if (array_key_exists('description', $body) && $body['description'] !== null) {
    if (!is_string($body['description'])) {
        spotCreateFail('description が不正です');
    }
    $description = trim($body['description']);
}

$radius = 50;
if (array_key_exists('allowed_radius_m', $body) && $body['allowed_radius_m'] !== null) {
    $rawRadius = $body['allowed_radius_m'];
    $parsed = null;
    if (is_int($rawRadius)) {
        $parsed = $rawRadius;
    } elseif (is_string($rawRadius) && ctype_digit(trim($rawRadius)) && strlen(trim($rawRadius)) <= 9) {
        $parsed = (int)trim($rawRadius);
    }
    if ($parsed === null || $parsed < 1 || $parsed > 100000) {
        spotCreateFail('allowed_radius_m は1〜100000の整数で指定してください');
    }
    $radius = $parsed;
}

// 管理画面 create_spot.php と同じバッジ名の規則（100 文字を超える場合は切り詰め）
$badgeName = $name . ' バッジ';
if (spotCreateStrLen($badgeName) > 100) {
    $badgeName = spotCreateSubstr($name, 96) . ' バッジ';
}

try {
    $stmt = $pdo->prepare('
        INSERT INTO spots
            (name, description, category, latitude, longitude, checkin_radius_m, badge_name, badge_image_url, prefecture, city)
        VALUES
            (:name, :description, :category, :latitude, :longitude, :radius, :badge_name, :badge_image_url, :prefecture, :city)
    ');
    $stmt->execute([
        ':name'            => $name,
        ':description'     => $description,
        ':category'        => $category,
        ':latitude'        => sprintf('%.7F', $lat),
        ':longitude'       => sprintf('%.7F', $lng),
        ':radius'          => $radius,
        ':badge_name'      => $badgeName,
        ':badge_image_url' => '',
        ':prefecture'      => $prefecture,
        ':city'            => $city,
    ]);
    $spotId = (int)$pdo->lastInsertId();
    if ($spotId <= 0) {
        throw new RuntimeException('failed to obtain inserted spot id');
    }
} catch (Throwable $e) {
    error_log('debug/spot_create.php error: ' . $e->getMessage());
    spotCreateFail('スポットの追加に失敗しました', 500);
}

debugAudit($pdo, $userId, 'spot_create', 'spot:' . $spotId, [
    'name'      => $name,
    'latitude'  => (float)sprintf('%.7F', $lat),
    'longitude' => (float)sprintf('%.7F', $lng),
]);

echo json_encode(['status' => 'ok', 'spot_id' => $spotId], JSON_UNESCAPED_UNICODE);
