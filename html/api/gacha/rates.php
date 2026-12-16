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
require_once __DIR__ . '/../lib/gacha.php';

try {
    $pdo = getDbConnection();

    $rateDefs = [];
    foreach (gachaPrizeCatalog() as $entry) {
        $rateDefs[] = [
            'type'          => $entry['type'],
            'code'          => $entry['code'],
            'rate_percent'  => (int)($entry['weight'] / 100),
            'quantity'      => $entry['quantity'],
            'fallback_name' => $entry['fallback_name'],
        ];
    }

    $avatarPartCodes = [];
    $itemCodes = [];
    foreach ($rateDefs as $def) {
        if ($def['type'] === 'avatar_part') {
            $avatarPartCodes[] = $def['code'];
        } else {
            $itemCodes[] = $def['code'];
        }
    }

    $avatarPartNames = [];
    if (!empty($avatarPartCodes)) {
        $placeholders = implode(',', array_fill(0, count($avatarPartCodes), '?'));
        $stmtAvatarParts = $pdo->prepare("SELECT code, name FROM avatar_parts WHERE code IN ({$placeholders})");
        $stmtAvatarParts->execute($avatarPartCodes);
        foreach ($stmtAvatarParts->fetchAll() as $row) {
            $avatarPartNames[(string)$row['code']] = (string)$row['name'];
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
        if ($def['type'] === 'avatar_part') {
            $name = $avatarPartNames[$code] ?? $def['fallback_name'];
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
