<?php
declare(strict_types=1);

/**
 * モック位置のセット／解除（ステージング専用・デバッグ ON 必須）。
 * モック位置はサーバー側セッションに保持し、state.php で参照できる。
 * RN クライアントはこの値を自分の現在地表示・送信座標にも反映する。
 */

require_once __DIR__ . '/../lib/debug_guard.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    debugNotFound();
}

[$pdo, $userId] = debugEndpointBoot();
debugRequireOn($pdo, $userId);

$body = debugJsonBody();
$action = isset($body['action']) && is_string($body['action']) ? $body['action'] : '';

if ($action === 'clear') {
    unset($_SESSION['debug_mock_location']);
    debugAudit($pdo, $userId, 'location_clear', null, null);
    echo json_encode(['status' => 'ok', 'mock_location' => null], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action !== 'set' || !isset($body['lat'], $body['lng']) || !is_numeric($body['lat']) || !is_numeric($body['lng'])) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'パラメータが不正です'], JSON_UNESCAPED_UNICODE);
    exit;
}

$lat = (float)$body['lat'];
$lng = (float)$body['lng'];
if (!is_finite($lat) || !is_finite($lng) || $lat < -90.0 || $lat > 90.0 || $lng < -180.0 || $lng > 180.0) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => '座標が範囲外です'], JSON_UNESCAPED_UNICODE);
    exit;
}

$_SESSION['debug_mock_location'] = ['lat' => $lat, 'lng' => $lng];
debugAudit($pdo, $userId, 'location_set', null, ['lat' => $lat, 'lng' => $lng]);

echo json_encode([
    'status'        => 'ok',
    'mock_location' => ['lat' => $lat, 'lng' => $lng],
], JSON_UNESCAPED_UNICODE);
