<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'status'  => 'error',
        'message' => 'Method Not Allowed',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../lib/progress.php';

const GACHA_COST_COIN = 100;
const GACHA_AVATAR_DUPLICATE_COIN = 50;
const GACHA_ITEM_OVERFLOW_UNIT_COIN = 10;

try {
    $pdo = getDbConnection();
    $userId = progressResolveSessionUserId($pdo);

    if ($userId === null) {
        http_response_code(401);
        echo json_encode([
            'status'  => 'error',
            'message' => 'ログインが必要です',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $gachaTable = [
        ['type' => 'avatar', 'code' => 'gacha_star',     'weight' => 300,  'quantity' => 1],
        ['type' => 'avatar', 'code' => 'gacha_festival', 'weight' => 600,  'quantity' => 1],
        ['type' => 'avatar', 'code' => 'gacha_snow',     'weight' => 600,  'quantity' => 1],
        ['type' => 'item',   'code' => 'range_ticket',   'weight' => 2000, 'quantity' => 1],
        ['type' => 'item',   'code' => 'xp_boost',       'weight' => 1500, 'quantity' => 1],
        ['type' => 'item',   'code' => 'hint_ticket',    'weight' => 2500, 'quantity' => 2],
        ['type' => 'item',   'code' => 'peek_ticket',    'weight' => 2500, 'quantity' => 2],
    ];

    $pdo->beginTransaction();

    progressEnsure($pdo, $userId);

    $stmtProgress = $pdo->prepare('
        SELECT coin_balance
        FROM user_progress
        WHERE user_id = :user_id
        LIMIT 1
        FOR UPDATE
    ');
    $stmtProgress->execute([':user_id' => $userId]);
    $coinBalance = (int)$stmtProgress->fetchColumn();

    if ($coinBalance < GACHA_COST_COIN) {
        $pdo->rollBack();
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => 'コインが不足しています',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    progressGrantCoins($pdo, $userId, -GACHA_COST_COIN, 'gacha_cost');

    $roll = random_int(1, 10000);
    $cumulative = 0;
    $picked = $gachaTable[count($gachaTable) - 1];
    foreach ($gachaTable as $entry) {
        $cumulative += $entry['weight'];
        if ($roll <= $cumulative) {
            $picked = $entry;
            break;
        }
    }

    $resultType = (string)$picked['type'];
    $resultCode = (string)$picked['code'];
    $resultQuantity = (int)$picked['quantity'];
    $resultAvatarId = null;
    $resultItemId = null;
    $resultName = '';
    $resultImagePath = null;
    $duplicate = false;
    $convertedCoin = 0;

    if ($resultType === 'avatar') {
        $stmtAvatar = $pdo->prepare('
            SELECT id, code, name, image_path
            FROM avatars
            WHERE code = :code
            LIMIT 1
        ');
        $stmtAvatar->execute([':code' => $resultCode]);
        $avatarRow = $stmtAvatar->fetch();
        if (!$avatarRow) {
            throw new RuntimeException('Avatar not found for code: ' . $resultCode);
        }

        $resultAvatarId = (int)$avatarRow['id'];
        $resultCode = (string)$avatarRow['code'];
        $resultName = (string)$avatarRow['name'];
        $resultImagePath = (string)$avatarRow['image_path'];
        $resultQuantity = 1;

        $isNew = progressUnlockAvatar($pdo, $userId, $resultCode);
        if (!$isNew) {
            $duplicate = true;
            $convertedCoin = GACHA_AVATAR_DUPLICATE_COIN;
            progressGrantCoins($pdo, $userId, $convertedCoin, 'gacha_duplicate');
        }
    } else {
        $stmtItem = $pdo->prepare('
            SELECT id, code, name, icon_path
            FROM items
            WHERE code = :code
            LIMIT 1
        ');
        $stmtItem->execute([':code' => $resultCode]);
        $itemRow = $stmtItem->fetch();
        if (!$itemRow) {
            throw new RuntimeException('Item not found for code: ' . $resultCode);
        }

        $resultItemId = (int)$itemRow['id'];
        $resultCode = (string)$itemRow['code'];
        $resultName = (string)$itemRow['name'];
        $resultImagePath = $itemRow['icon_path'] !== null ? (string)$itemRow['icon_path'] : null;

        $actual = progressGrantItem($pdo, $userId, $resultCode, $resultQuantity, 'gacha');
        $overflow = max(0, $resultQuantity - $actual);
        $convertedCoin = $overflow * GACHA_ITEM_OVERFLOW_UNIT_COIN;
        if ($convertedCoin > 0) {
            progressGrantCoins($pdo, $userId, $convertedCoin, 'gacha_duplicate');
        }
    }

    $stmtLog = $pdo->prepare('
        INSERT INTO gacha_logs (
            user_id,
            cost_coin,
            result_type,
            result_avatar_id,
            result_item_id,
            result_quantity,
            converted_coin
        ) VALUES (
            :user_id,
            :cost_coin,
            :result_type,
            :result_avatar_id,
            :result_item_id,
            :result_quantity,
            :converted_coin
        )
    ');
    $stmtLog->execute([
        ':user_id'          => $userId,
        ':cost_coin'        => GACHA_COST_COIN,
        ':result_type'      => $resultType,
        ':result_avatar_id' => $resultAvatarId,
        ':result_item_id'   => $resultItemId,
        ':result_quantity'  => $resultQuantity,
        ':converted_coin'   => $convertedCoin,
    ]);

    $stmtLatest = $pdo->prepare('
        SELECT coin_balance
        FROM user_progress
        WHERE user_id = :user_id
        LIMIT 1
    ');
    $stmtLatest->execute([':user_id' => $userId]);
    $latestCoinBalance = (int)$stmtLatest->fetchColumn();

    $pdo->commit();

    echo json_encode([
        'status'       => 'success',
        'result'       => [
            'type'           => $resultType,
            'code'           => $resultCode,
            'name'           => $resultName,
            'image_path'     => $resultImagePath,
            'quantity'       => $resultQuantity,
            'duplicate'      => $duplicate,
            'converted_coin' => $convertedCoin,
        ],
        'coin_balance' => $latestCoinBalance,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('gacha/draw error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'ガチャの実行に失敗しました',
    ], JSON_UNESCAPED_UNICODE);
}
