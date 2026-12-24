<?php
declare(strict_types=1);

/**
 * リセット系の統合エンドポイント（ステージング専用・デバッグ ON 必須・対象は自分のみ）。
 *
 * type:
 *  - quiz_history: クイズ回答履歴（quiz_logs）を削除。{spot_id} 指定でそのスポット分のみ。
 *  - first_clear:  一番乗り状態のリセット。{spot_id} 必須。
 *                  ※ spot_first_clears はスポット単位の全体状態（ユーザー単位ではない）ため、
 *                    そのスポットの記録を消すと他のユーザーが再度ボーナス対象になり得る。
 *                    監査ログには必ず残す。
 *  - achievements: 実績の付与記録（xp_events の event_type='achievement'）を削除し、再獲得可能にする。
 *                  ※ XP 合計は変わらない。
 *  - play_data:    自分のプレイデータを初期状態に戻す（進捗・所持品・履歴を削除し、
 *                  user_progress を初期値へ）。アカウント自体とニックネーム、デバッグ入室記録は残す。
 *                  誤操作防止のため {confirm: "RESET"} が必須。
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

try {
    switch ($type) {
        case 'quiz_history': {
            $spotId = isset($body['spot_id']) && is_numeric($body['spot_id']) ? (int)$body['spot_id'] : 0;
            if ($spotId > 0) {
                $stmt = $pdo->prepare('
                    DELETE ql FROM quiz_logs ql
                    JOIN quizzes q ON q.id = ql.quiz_id
                    WHERE ql.user_id = :user_id AND q.spot_id = :spot_id
                ');
                $stmt->execute([':user_id' => $userId, ':spot_id' => $spotId]);
                $target = 'spot:' . $spotId;
            } else {
                $stmt = $pdo->prepare('DELETE FROM quiz_logs WHERE user_id = :user_id');
                $stmt->execute([':user_id' => $userId]);
                $target = null;
            }
            $affected = $stmt->rowCount();
            debugAudit($pdo, $userId, 'reset_quiz_history', $target, ['affected' => $affected]);
            echo json_encode(['status' => 'ok', 'type' => 'quiz_history', 'affected' => $affected], JSON_UNESCAPED_UNICODE);
            exit;
        }

        case 'first_clear': {
            $spotId = isset($body['spot_id']) && is_numeric($body['spot_id']) ? (int)$body['spot_id'] : 0;
            if ($spotId <= 0) {
                http_response_code(400);
                echo json_encode(['status' => 'error', 'message' => 'spot_id が必要です'], JSON_UNESCAPED_UNICODE);
                exit;
            }
            $stmtSpot = $pdo->prepare('SELECT id FROM spots WHERE id = :spot_id LIMIT 1');
            $stmtSpot->execute([':spot_id' => $spotId]);
            if (!$stmtSpot->fetch()) {
                http_response_code(400);
                echo json_encode(['status' => 'error', 'message' => 'スポットが存在しません'], JSON_UNESCAPED_UNICODE);
                exit;
            }
            $stmt = $pdo->prepare('DELETE FROM spot_first_clears WHERE spot_id = :spot_id');
            $stmt->execute([':spot_id' => $spotId]);
            $affected = $stmt->rowCount();
            debugAudit($pdo, $userId, 'reset_first_clear', 'spot:' . $spotId, ['affected' => $affected, 'scope' => 'global_spot_state']);
            echo json_encode(['status' => 'ok', 'type' => 'first_clear', 'spot_id' => $spotId, 'affected' => $affected], JSON_UNESCAPED_UNICODE);
            exit;
        }

        case 'achievements': {
            $stmt = $pdo->prepare("DELETE FROM xp_events WHERE user_id = :user_id AND event_type = 'achievement'");
            $stmt->execute([':user_id' => $userId]);
            $affected = $stmt->rowCount();
            debugAudit($pdo, $userId, 'reset_achievements', null, ['affected' => $affected]);
            echo json_encode(['status' => 'ok', 'type' => 'achievements', 'affected' => $affected], JSON_UNESCAPED_UNICODE);
            exit;
        }

        case 'play_data': {
            if (($body['confirm'] ?? '') !== 'RESET') {
                http_response_code(400);
                echo json_encode(['status' => 'error', 'message' => 'confirm: "RESET" が必要です'], JSON_UNESCAPED_UNICODE);
                exit;
            }

            $tables = [
                'user_badges',
                'quiz_logs',
                'user_items',
                'user_item_effects',
                'user_unlocked_parts',
                'user_avatar_parts',
                'user_unlocked_avatars',
                'xp_events',
                'coin_logs',
                'user_steps_daily',
            ];

            $counts = [];
            $pdo->beginTransaction();
            foreach ($tables as $table) {
                // テーブル名は固定リストのみ（外部入力を使わない）。
                $stmt = $pdo->prepare("DELETE FROM {$table} WHERE user_id = :user_id");
                $stmt->execute([':user_id' => $userId]);
                $counts[$table] = $stmt->rowCount();
            }
            $stmtProgress = $pdo->prepare('
                UPDATE user_progress SET xp_total = 0, level = 1, coin_balance = 0 WHERE user_id = :user_id
            ');
            $stmtProgress->execute([':user_id' => $userId]);
            $pdo->commit();

            debugAudit($pdo, $userId, 'reset_play_data', null, ['deleted' => $counts]);
            echo json_encode(['status' => 'ok', 'type' => 'play_data', 'deleted' => $counts], JSON_UNESCAPED_UNICODE);
            exit;
        }

        default:
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'type が不正です'], JSON_UNESCAPED_UNICODE);
            exit;
    }
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('debug reset.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'internal server error'], JSON_UNESCAPED_UNICODE);
}
