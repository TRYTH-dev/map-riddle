<?php
declare(strict_types=1);

session_start();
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
require_once __DIR__ . '/../lib/progress.php';

/**
 * JSON文字列をJSONオブジェクト（stdClass）としてデコードする。
 */
function itemsDecodeJsonObject(?string $raw): stdClass
{
    if ($raw === null || $raw === '') {
        return new stdClass();
    }

    $decoded = json_decode($raw, false);
    if ($decoded instanceof stdClass) {
        return $decoded;
    }

    return new stdClass();
}

try {
    $pdo = getDbConnection();
    $userId = progressResolveSessionUserId($pdo);

    if ($userId === null) {
        echo json_encode([
            'status'    => 'guest',
            'logged_in' => false,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $progress = progressEnsure($pdo, $userId);

    $stmtItems = $pdo->prepare('
        SELECT
            i.code,
            i.name,
            i.description,
            i.icon_path,
            i.effect_type,
            i.effect_params,
            i.max_hold,
            i.coin_price,
            COALESCE(ui.quantity, 0) AS quantity
        FROM items i
        LEFT JOIN user_items ui
            ON ui.item_id = i.id
           AND ui.user_id = :user_id
        ORDER BY i.id ASC
    ');
    $stmtItems->execute([':user_id' => $userId]);

    $items = [];
    foreach ($stmtItems->fetchAll() as $row) {
        $items[] = [
            'code'          => (string)$row['code'],
            'name'          => (string)$row['name'],
            'description'   => (string)$row['description'],
            'icon_path'     => $row['icon_path'] !== null ? (string)$row['icon_path'] : null,
            'effect_type'   => (string)$row['effect_type'],
            'effect_params' => itemsDecodeJsonObject(is_string($row['effect_params'] ?? null) ? $row['effect_params'] : null),
            'max_hold'      => (int)$row['max_hold'],
            'coin_price'    => $row['coin_price'] !== null ? (int)$row['coin_price'] : null,
            'quantity'      => (int)$row['quantity'],
        ];
    }

    $stmtEffects = $pdo->prepare('
        SELECT
            i.code AS item_code,
            i.effect_type,
            uie.spot_id,
            uie.effect_params,
            uie.started_at,
            uie.expires_at,
            GREATEST(0, TIMESTAMPDIFF(SECOND, NOW(), uie.expires_at)) AS remaining_sec
        FROM user_item_effects uie
        INNER JOIN items i ON i.id = uie.item_id
        WHERE uie.user_id = :user_id
          AND uie.expires_at > NOW()
        ORDER BY uie.expires_at ASC, uie.id ASC
    ');
    $stmtEffects->execute([':user_id' => $userId]);

    $activeEffects = [];
    foreach ($stmtEffects->fetchAll() as $row) {
        $activeEffects[] = [
            'item_code'     => (string)$row['item_code'],
            'effect_type'   => (string)$row['effect_type'],
            'spot_id'       => $row['spot_id'] !== null ? (int)$row['spot_id'] : null,
            'effect_params' => itemsDecodeJsonObject(is_string($row['effect_params'] ?? null) ? $row['effect_params'] : null),
            'started_at'    => (string)$row['started_at'],
            'expires_at'    => (string)$row['expires_at'],
            'remaining_sec' => (int)$row['remaining_sec'],
        ];
    }

    echo json_encode([
        'status'         => 'success',
        'logged_in'      => true,
        'coin_balance'   => (int)$progress['coin_balance'],
        'items'          => $items,
        'active_effects' => $activeEffects,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('items/list error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'アイテム情報の取得に失敗しました',
    ], JSON_UNESCAPED_UNICODE);
}
