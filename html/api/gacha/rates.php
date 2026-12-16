<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode([
        'status'  => 'error',
        'message' => 'Method Not Allowed',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/../config/db.php';

const GACHA_COST_COIN = 100;

try {
    $pdo = getDbConnection();

    $rateDefs = [
        ['type' => 'avatar', 'code' => 'gacha_star',     'rate_percent' => 3,  'quantity' => 1, 'fallback_name' => '星空の装い'],
        ['type' => 'avatar', 'code' => 'gacha_festival', 'rate_percent' => 6,  'quantity' => 1, 'fallback_name' => '祭りの装い'],
        ['type' => 'avatar', 'code' => 'gacha_snow',     'rate_percent' => 6,  'quantity' => 1, 'fallback_name' => '雪国の装い'],
        ['type' => 'item',   'code' => 'range_ticket',   'rate_percent' => 20, 'quantity' => 1, 'fallback_name' => '範囲拡大チケット'],
        ['type' => 'item',   'code' => 'xp_boost',       'rate_percent' => 15, 'quantity' => 1, 'fallback_name' => 'XPブースト'],
        ['type' => 'item',   'code' => 'hint_ticket',    'rate_percent' => 25, 'quantity' => 2, 'fallback_name' => 'ヒントチケット'],
        ['type' => 'item',   'code' => 'peek_ticket',    'rate_percent' => 25, 'quantity' => 2, 'fallback_name' => 'おためしチケット'],
    ];

    $avatarCodes = [];
    $itemCodes = [];
    foreach ($rateDefs as $def) {
        if ($def['type'] === 'avatar') {
            $avatarCodes[] = $def['code'];
        } else {
            $itemCodes[] = $def['code'];
        }
    }

    $avatarNames = [];
    if (!empty($avatarCodes)) {
        $placeholders = implode(',', array_fill(0, count($avatarCodes), '?'));
        $stmtAvatars = $pdo->prepare("SELECT code, name FROM avatars WHERE code IN ({$placeholders})");
        $stmtAvatars->execute($avatarCodes);
        foreach ($stmtAvatars->fetchAll() as $row) {
            $avatarNames[(string)$row['code']] = (string)$row['name'];
        }
    }

    $itemNames = [];
    if (!empty($itemCodes)) {
        $placeholders = implode(',', array_fill(0, count($itemCodes), '?'));
        $stmtItems = $pdo->prepare("SELECT code, name FROM items WHERE code IN ({$placeholders})");
        $stmtItems->execute($itemCodes);
        foreach ($stmtItems->fetchAll() as $row) {
            $itemNames[(string)$row['code']] = (string)$row['name'];
        }
    }

    $rates = [];
    foreach ($rateDefs as $def) {
        $code = $def['code'];
        if ($def['type'] === 'avatar') {
            $name = $avatarNames[$code] ?? $def['fallback_name'];
        } else {
            $name = $itemNames[$code] ?? $def['fallback_name'];
        }

        $rates[] = [
            'type'         => $def['type'],
            'code'         => $code,
            'name'         => $name,
            'rate_percent' => $def['rate_percent'],
            'quantity'     => $def['quantity'],
        ];
    }

    echo json_encode([
        'status'    => 'success',
        'cost_coin' => GACHA_COST_COIN,
        'rates'     => $rates,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('gacha/rates error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => '提供割合の取得に失敗しました',
    ], JSON_UNESCAPED_UNICODE);
}
