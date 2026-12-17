<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../lib/progress.php';
require_once __DIR__ . '/../lib/gacha.php';

/**
 * ガチャの抽選・付与・ログ記録をトランザクション内で実行する。
 *
 * @param int|null $fixedRoll テスト用固定ロール値（1〜10000）。本番 HTTP リクエストからは常に null。
 * @return array<string, mixed>
 */
function gachaExecuteDraw(PDO $pdo, int $userId, ?int $fixedRoll = null): array
{
    $gachaTable = gachaPrizeCatalog();

    $pdo->beginTransaction();

    try {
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
            return [
                'ok'          => false,
                'http_status' => 400,
                'message'     => 'コインが不足しています',
            ];
        }

        progressGrantCoins($pdo, $userId, -GACHA_COST_COIN, 'gacha_cost');

        $roll = $fixedRoll !== null ? $fixedRoll : random_int(1, 10000);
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

        if ($resultType === 'avatar_part') {
            $stmtPart = $pdo->prepare('
                SELECT id, code, name, image_front
                FROM avatar_parts
                WHERE code = :code
                LIMIT 1
            ');
            $stmtPart->execute([':code' => $resultCode]);
            $partRow = $stmtPart->fetch();
            if (!$partRow) {
                throw new RuntimeException('Avatar part not found for code: ' . $resultCode);
            }

            $resultAvatarId = (int)$partRow['id'];
            $resultCode = (string)$partRow['code'];
            $resultName = (string)$partRow['name'];
            $resultImagePath = ($partRow['image_front'] !== null && trim((string)$partRow['image_front']) !== '')
                ? trim((string)$partRow['image_front'])
                : null;
            $resultQuantity = 1;

            $stmtUnlock = $pdo->prepare('
                INSERT IGNORE INTO user_unlocked_parts (user_id, part_id)
                VALUES (:user_id, :part_id)
            ');
            $stmtUnlock->execute([
                ':user_id' => $userId,
                ':part_id' => $resultAvatarId,
            ]);
            $isNew = $stmtUnlock->rowCount() > 0;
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

        return [
            'ok'           => true,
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
        ];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

if (!defined('GACHA_DRAW_LIBRARY_ONLY')) {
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

        $draw = gachaExecuteDraw($pdo, $userId);
        if (empty($draw['ok'])) {
            http_response_code((int)($draw['http_status'] ?? 400));
            echo json_encode([
                'status'  => 'error',
                'message' => (string)($draw['message'] ?? 'ガチャの実行に失敗しました'),
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        echo json_encode([
            'status'       => 'success',
            'result'       => $draw['result'],
            'coin_balance' => $draw['coin_balance'],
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
}
