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

    $rawBody = file_get_contents('php://input');
    $body = json_decode($rawBody !== false ? $rawBody : '', true);
    if (!is_array($body) || !isset($body['item_code']) || !is_string($body['item_code']) || trim($body['item_code']) === '') {
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => 'アイテムコードが不正です',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $itemCode = trim($body['item_code']);

    $stmtItem = $pdo->prepare('
        SELECT id, code, max_hold, coin_price
        FROM items
        WHERE code = :code
        LIMIT 1
    ');
    $stmtItem->execute([':code' => $itemCode]);
    $itemRow = $stmtItem->fetch();

    if (!$itemRow || $itemRow['coin_price'] === null) {
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => 'このアイテムはコイン交換できません',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $itemId = (int)$itemRow['id'];
    $maxHold = (int)$itemRow['max_hold'];
    $coinPrice = (int)$itemRow['coin_price'];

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

    if ($coinBalance < $coinPrice) {
        $pdo->rollBack();
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => 'コインが不足しています',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmtUserItem = $pdo->prepare('
        SELECT quantity
        FROM user_items
        WHERE user_id = :user_id
          AND item_id = :item_id
        LIMIT 1
        FOR UPDATE
    ');
    $stmtUserItem->execute([
        ':user_id' => $userId,
        ':item_id' => $itemId,
    ]);
    $userItemRow = $stmtUserItem->fetch();
    $currentQty = $userItemRow ? (int)$userItemRow['quantity'] : 0;

    if ($maxHold > 0 && $currentQty >= $maxHold) {
        $pdo->rollBack();
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => '所持上限に達しています',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $newBalance = $coinBalance - $coinPrice;
    $newQty = $currentQty + 1;

    $stmtDeductCoins = $pdo->prepare('
        UPDATE user_progress
        SET coin_balance = coin_balance - :price
        WHERE user_id = :user_id
    ');
    $stmtDeductCoins->execute([
        ':price'   => $coinPrice,
        ':user_id' => $userId,
    ]);

    $stmtCoinLog = $pdo->prepare("
        INSERT INTO coin_logs (user_id, delta, reason, ref_id)
        VALUES (:user_id, :delta, 'exchange', :ref_id)
    ");
    $stmtCoinLog->execute([
        ':user_id' => $userId,
        ':delta'   => -$coinPrice,
        ':ref_id'  => $itemId,
    ]);

    $stmtUpsertItem = $pdo->prepare('
        INSERT INTO user_items (user_id, item_id, quantity)
        VALUES (:user_id, :item_id, :insert_qty)
        ON DUPLICATE KEY UPDATE quantity = :update_qty
    ');
    $stmtUpsertItem->execute([
        ':user_id'    => $userId,
        ':item_id'    => $itemId,
        ':insert_qty' => $newQty,
        ':update_qty' => $newQty,
    ]);

    $stmtItemLog = $pdo->prepare("
        INSERT INTO user_item_logs (user_id, item_id, delta, reason, ref_id)
        VALUES (:user_id, :item_id, 1, 'exchange', NULL)
    ");
    $stmtItemLog->execute([
        ':user_id' => $userId,
        ':item_id' => $itemId,
    ]);

    $pdo->commit();

    echo json_encode([
        'status'       => 'success',
        'item_code'    => (string)$itemRow['code'],
        'quantity'     => $newQty,
        'coin_balance' => $newBalance,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('items/exchange error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'アイテムの交換に失敗しました',
    ], JSON_UNESCAPED_UNICODE);
}
