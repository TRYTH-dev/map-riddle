<?php
declare(strict_types=1);

/**
 * 付与／剥奪の統合エンドポイント（ステージング専用・デバッグ ON 必須・対象は自分のみ）。
 *
 * type:
 *  - stamp: {spot_id} または {all: true}、action: grant|revoke（user_badges の付け外し）
 *  - xp:    {amount: 符号付き整数} で増減、または {level: N} でレベル直接指定（xp_total を逆算）
 *  - coin:  {amount: 符号付き整数} で増減（残高が負にならないようクランプ、coin_logs に debug として記録）
 *  - item:  {code, quantity}、action: grant|revoke
 *  - part:  {code} または {all: true}、action: grant|revoke（user_unlocked_parts の付け外し。
 *           季節パーツの装着可否は avatar/select.php 側のデバッグバイパスで扱う）
 *
 * 全操作を debug_audit_log に記録する。
 */

require_once __DIR__ . '/../lib/debug_guard.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    debugNotFound();
}

[$pdo, $userId] = debugEndpointBoot();
debugRequireOn($pdo, $userId);

$body = debugJsonBody();
$type = isset($body['type']) && is_string($body['type']) ? $body['type'] : '';
$action = isset($body['action']) && is_string($body['action']) ? $body['action'] : 'grant';
if (!in_array($action, ['grant', 'revoke'], true)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'action が不正です'], JSON_UNESCAPED_UNICODE);
    exit;
}

function debugGrantBadRequest(string $message): void
{
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    switch ($type) {
        case 'stamp': {
            $all = !empty($body['all']);
            if ($all) {
                if ($action === 'grant') {
                    $stmt = $pdo->prepare('
                        INSERT IGNORE INTO user_badges (user_id, spot_id)
                        SELECT :user_id, id FROM spots
                    ');
                    $stmt->execute([':user_id' => $userId]);
                } else {
                    $stmt = $pdo->prepare('DELETE FROM user_badges WHERE user_id = :user_id');
                    $stmt->execute([':user_id' => $userId]);
                }
                $affected = $stmt->rowCount();
                debugAudit($pdo, $userId, 'stamp_' . $action . '_all', null, ['affected' => $affected]);
                echo json_encode(['status' => 'ok', 'type' => 'stamp', 'action' => $action, 'affected' => $affected], JSON_UNESCAPED_UNICODE);
                exit;
            }

            $spotId = isset($body['spot_id']) && is_numeric($body['spot_id']) ? (int)$body['spot_id'] : 0;
            if ($spotId <= 0) {
                debugGrantBadRequest('spot_id が不正です');
            }
            $stmtSpot = $pdo->prepare('SELECT id FROM spots WHERE id = :spot_id LIMIT 1');
            $stmtSpot->execute([':spot_id' => $spotId]);
            if (!$stmtSpot->fetch()) {
                debugGrantBadRequest('スポットが存在しません');
            }
            if ($action === 'grant') {
                $stmt = $pdo->prepare('INSERT IGNORE INTO user_badges (user_id, spot_id) VALUES (:user_id, :spot_id)');
            } else {
                $stmt = $pdo->prepare('DELETE FROM user_badges WHERE user_id = :user_id AND spot_id = :spot_id');
            }
            $stmt->execute([':user_id' => $userId, ':spot_id' => $spotId]);
            $affected = $stmt->rowCount();
            debugAudit($pdo, $userId, 'stamp_' . $action, 'spot:' . $spotId, ['affected' => $affected]);
            echo json_encode(['status' => 'ok', 'type' => 'stamp', 'action' => $action, 'spot_id' => $spotId, 'affected' => $affected], JSON_UNESCAPED_UNICODE);
            exit;
        }

        case 'xp': {
            $before = progressEnsure($pdo, $userId);

            if (isset($body['level']) && is_numeric($body['level'])) {
                $targetLevel = max(1, min(999, (int)$body['level']));
                $newXp = progressXpForLevel($targetLevel);
                $newLevel = progressCappedLevel($pdo, $newXp);
                $mode = 'set_level';
                $detail = ['target_level' => $targetLevel];
            } elseif (isset($body['amount']) && is_numeric($body['amount'])) {
                $amount = (int)$body['amount'];
                $newXp = max(0, $before['xp_total'] + $amount);
                $newLevel = progressCappedLevel($pdo, $newXp);
                $mode = 'delta';
                $detail = ['amount' => $amount];
            } else {
                debugGrantBadRequest('amount または level が必要です');
            }

            $stmt = $pdo->prepare('UPDATE user_progress SET xp_total = :xp, level = :level WHERE user_id = :user_id');
            $stmt->execute([':xp' => $newXp, ':level' => $newLevel, ':user_id' => $userId]);

            $detail += [
                'xp_before'    => $before['xp_total'],
                'xp_after'     => $newXp,
                'level_before' => $before['level'],
                'level_after'  => $newLevel,
            ];
            debugAudit($pdo, $userId, 'xp_' . $mode, null, $detail);
            echo json_encode([
                'status' => 'ok', 'type' => 'xp', 'mode' => $mode,
                'xp_total' => $newXp, 'level' => $newLevel,
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        case 'coin': {
            if (!isset($body['amount']) || !is_numeric($body['amount'])) {
                debugGrantBadRequest('amount が必要です');
            }
            $before = progressEnsure($pdo, $userId);
            $amount = (int)$body['amount'];
            // 残高が負にならないよう、剥奪側は残高までにクランプする。
            if ($amount < 0 && $before['coin_balance'] + $amount < 0) {
                $amount = -$before['coin_balance'];
            }
            progressGrantCoins($pdo, $userId, $amount, 'debug', null);
            $after = progressEnsure($pdo, $userId);
            debugAudit($pdo, $userId, 'coin_delta', null, [
                'amount'        => $amount,
                'balance_before' => $before['coin_balance'],
                'balance_after'  => $after['coin_balance'],
            ]);
            echo json_encode([
                'status' => 'ok', 'type' => 'coin',
                'amount' => $amount, 'coin_balance' => $after['coin_balance'],
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        case 'item': {
            $code = isset($body['code']) && is_string($body['code']) ? trim($body['code']) : '';
            $qty = isset($body['quantity']) && is_numeric($body['quantity']) ? (int)$body['quantity'] : 0;
            if ($code === '' || $qty <= 0) {
                debugGrantBadRequest('code と quantity（正の整数）が必要です');
            }
            $stmtItem = $pdo->prepare('SELECT id FROM items WHERE code = :code LIMIT 1');
            $stmtItem->execute([':code' => $code]);
            $itemRow = $stmtItem->fetch();
            if (!$itemRow) {
                debugGrantBadRequest('アイテムが存在しません');
            }
            $itemId = (int)$itemRow['id'];

            if ($action === 'grant') {
                $changed = progressGrantItem($pdo, $userId, $code, $qty, 'debug', null);
            } else {
                $stmtCur = $pdo->prepare('SELECT quantity FROM user_items WHERE user_id = :user_id AND item_id = :item_id LIMIT 1 FOR UPDATE');
                $pdo->beginTransaction();
                $stmtCur->execute([':user_id' => $userId, ':item_id' => $itemId]);
                $curRow = $stmtCur->fetch();
                $current = $curRow ? (int)$curRow['quantity'] : 0;
                $changed = min($qty, $current);
                if ($changed > 0) {
                    $stmtUpd = $pdo->prepare('UPDATE user_items SET quantity = quantity - :qty WHERE user_id = :user_id AND item_id = :item_id');
                    $stmtUpd->execute([':qty' => $changed, ':user_id' => $userId, ':item_id' => $itemId]);
                    $stmtLog = $pdo->prepare('
                        INSERT INTO user_item_logs (user_id, item_id, delta, reason, ref_id)
                        VALUES (:user_id, :item_id, :delta, :reason, NULL)
                    ');
                    $stmtLog->execute([':user_id' => $userId, ':item_id' => $itemId, ':delta' => -$changed, ':reason' => 'debug']);
                }
                $pdo->commit();
            }

            $stmtNow = $pdo->prepare('SELECT quantity FROM user_items WHERE user_id = :user_id AND item_id = :item_id LIMIT 1');
            $stmtNow->execute([':user_id' => $userId, ':item_id' => $itemId]);
            $nowQty = ($row = $stmtNow->fetch()) ? (int)$row['quantity'] : 0;

            debugAudit($pdo, $userId, 'item_' . $action, 'item:' . $code, ['quantity' => $qty, 'changed' => $changed, 'now' => $nowQty]);
            echo json_encode([
                'status' => 'ok', 'type' => 'item', 'action' => $action,
                'code' => $code, 'changed' => $changed, 'quantity' => $nowQty,
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        case 'part': {
            $all = !empty($body['all']);
            if ($all) {
                if ($action === 'grant') {
                    $stmt = $pdo->prepare('
                        INSERT IGNORE INTO user_unlocked_parts (user_id, part_id)
                        SELECT :user_id, id FROM avatar_parts
                    ');
                    $stmt->execute([':user_id' => $userId]);
                } else {
                    $stmt = $pdo->prepare('DELETE FROM user_unlocked_parts WHERE user_id = :user_id');
                    $stmt->execute([':user_id' => $userId]);
                }
                $affected = $stmt->rowCount();
                debugAudit($pdo, $userId, 'part_' . $action . '_all', null, ['affected' => $affected]);
                echo json_encode(['status' => 'ok', 'type' => 'part', 'action' => $action, 'affected' => $affected], JSON_UNESCAPED_UNICODE);
                exit;
            }

            $code = isset($body['code']) && is_string($body['code']) ? trim($body['code']) : '';
            if ($code === '') {
                debugGrantBadRequest('code が必要です');
            }
            $stmtPart = $pdo->prepare('SELECT id FROM avatar_parts WHERE code = :code LIMIT 1');
            $stmtPart->execute([':code' => $code]);
            $partRow = $stmtPart->fetch();
            if (!$partRow) {
                debugGrantBadRequest('パーツが存在しません');
            }
            $partId = (int)$partRow['id'];
            if ($action === 'grant') {
                $stmt = $pdo->prepare('INSERT IGNORE INTO user_unlocked_parts (user_id, part_id) VALUES (:user_id, :part_id)');
            } else {
                $stmt = $pdo->prepare('DELETE FROM user_unlocked_parts WHERE user_id = :user_id AND part_id = :part_id');
            }
            $stmt->execute([':user_id' => $userId, ':part_id' => $partId]);
            $affected = $stmt->rowCount();
            debugAudit($pdo, $userId, 'part_' . $action, 'part:' . $code, ['affected' => $affected]);
            echo json_encode(['status' => 'ok', 'type' => 'part', 'action' => $action, 'code' => $code, 'affected' => $affected], JSON_UNESCAPED_UNICODE);
            exit;
        }

        default:
            debugGrantBadRequest('type が不正です');
    }
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('debug grant.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'internal server error'], JSON_UNESCAPED_UNICODE);
}
