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
require_once __DIR__ . '/../lib/geo.php';
require_once __DIR__ . '/../lib/progress.php';

/**
 * 所持アイテムを1個減算し、利用ログと残数を返す（所持不足時はロールバックして400応答）。
 */
function itemsConsumeOne(PDO $pdo, int $userId, int $itemId, string $itemName, ?int $refId): int
{
    $stmtDec = $pdo->prepare('
        UPDATE user_items
        SET quantity = quantity - 1
        WHERE user_id = :user_id
          AND item_id = :item_id
          AND quantity >= 1
    ');
    $stmtDec->execute([
        ':user_id' => $userId,
        ':item_id' => $itemId,
    ]);

    if ($stmtDec->rowCount() <= 0) {
        $pdo->rollBack();
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => $itemName . 'を持っていません',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmtLog = $pdo->prepare("
        INSERT INTO user_item_logs (user_id, item_id, delta, reason, ref_id)
        VALUES (:user_id, :item_id, -1, 'use', :ref_id)
    ");
    $stmtLog->execute([
        ':user_id' => $userId,
        ':item_id' => $itemId,
        ':ref_id'  => $refId,
    ]);

    $stmtRem = $pdo->prepare('
        SELECT quantity
        FROM user_items
        WHERE user_id = :user_id
          AND item_id = :item_id
        LIMIT 1
    ');
    $stmtRem->execute([
        ':user_id' => $userId,
        ':item_id' => $itemId,
    ]);

    return max(0, (int)$stmtRem->fetchColumn());
}

/**
 * 効果行を作成し、DB上の expires_at 文字列を返す。
 */
function itemsCreateEffect(
    PDO $pdo,
    int $userId,
    int $itemId,
    ?int $spotId,
    string $rawParams,
    int $durationSec
): string {
    $stmtInsert = $pdo->prepare('
        INSERT INTO user_item_effects (user_id, item_id, spot_id, effect_params, started_at, expires_at)
        VALUES (:user_id, :item_id, :spot_id, :effect_params, NOW(), TIMESTAMPADD(SECOND, :duration_sec, NOW()))
    ');
    $stmtInsert->bindValue(':user_id', $userId, PDO::PARAM_INT);
    $stmtInsert->bindValue(':item_id', $itemId, PDO::PARAM_INT);
    if ($spotId !== null) {
        $stmtInsert->bindValue(':spot_id', $spotId, PDO::PARAM_INT);
    } else {
        $stmtInsert->bindValue(':spot_id', null, PDO::PARAM_NULL);
    }
    $stmtInsert->bindValue(':effect_params', $rawParams, PDO::PARAM_STR);
    $stmtInsert->bindValue(':duration_sec', $durationSec, PDO::PARAM_INT);
    $stmtInsert->execute();

    $effectId = (int)$pdo->lastInsertId();
    $stmtExp = $pdo->prepare('SELECT expires_at FROM user_item_effects WHERE id = :id LIMIT 1');
    $stmtExp->execute([':id' => $effectId]);

    return (string)$stmtExp->fetchColumn();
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

    $rawBody = file_get_contents('php://input');
    $body = json_decode($rawBody !== false ? $rawBody : '', true);
    if (!is_array($body)) {
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => 'リクエストボディが不正です',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if (!isset($body['item_code']) || !is_string($body['item_code']) || trim($body['item_code']) === '') {
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => 'アイテムコードが不正です',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $itemCode = trim($body['item_code']);

    $stmtItem = $pdo->prepare('
        SELECT id, code, name, effect_type, effect_params
        FROM items
        WHERE code = :code
        LIMIT 1
    ');
    $stmtItem->execute([':code' => $itemCode]);
    $itemRow = $stmtItem->fetch();

    if (!$itemRow) {
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => '指定されたアイテムが存在しません',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $itemId = (int)$itemRow['id'];
    $itemName = (string)$itemRow['name'];
    $rawMasterParams = (is_string($itemRow['effect_params'] ?? null) && $itemRow['effect_params'] !== '')
        ? $itemRow['effect_params']
        : '{}';
    $masterParams = json_decode($rawMasterParams, true);
    if (!is_array($masterParams)) {
        $masterParams = [];
        $rawMasterParams = '{}';
    }

    $email = $_SESSION['user']['email'] ?? $_SESSION['email'] ?? null;
    $isAdmin = (strtolower(trim((string)$email)) === 'tryth.dev@gmail.com');

    $pdo->beginTransaction();

    if ($itemCode === 'range_ticket' || $itemCode === 'peek_ticket') {
        $spotId = (isset($body['spot_id']) && is_numeric($body['spot_id'])) ? (int)$body['spot_id'] : 0;
        if ($spotId <= 0) {
            $pdo->rollBack();
            http_response_code(400);
            echo json_encode([
                'status'  => 'error',
                'message' => 'スポットIDが不正です',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $stmtSpot = $pdo->prepare('SELECT id FROM spots WHERE id = :spot_id LIMIT 1');
        $stmtSpot->execute([':spot_id' => $spotId]);
        if (!$stmtSpot->fetch()) {
            $pdo->rollBack();
            http_response_code(400);
            echo json_encode([
                'status'  => 'error',
                'message' => '指定されたスポットが存在しません',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        if ($itemCode === 'range_ticket' && $isAdmin) {
            $pdo->rollBack();
            echo json_encode([
                'status'     => 'success',
                'consumed'   => false,
                'admin_skip' => true,
                'message'    => '管理者アカウントではチケットは消費されません',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $effectType = ($itemCode === 'range_ticket') ? 'radius_expand' : 'peek';
        if (progressGetActiveEffect($pdo, $userId, $effectType, $spotId) !== null) {
            $pdo->rollBack();
            http_response_code(409);
            echo json_encode([
                'status'  => 'error',
                'message' => ($itemCode === 'range_ticket')
                    ? 'このスポットでは既に範囲拡大チケットが効果中です'
                    : 'このスポットでは既におためしチケットが効果中です',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $remaining = itemsConsumeOne($pdo, $userId, $itemId, $itemName, $spotId);
        $durationSec = (isset($masterParams['duration_sec']) && is_numeric($masterParams['duration_sec']) && (int)$masterParams['duration_sec'] > 0)
            ? (int)$masterParams['duration_sec']
            : 1800;

        $expiresAt = itemsCreateEffect($pdo, $userId, $itemId, $spotId, $rawMasterParams, $durationSec);
        $pdo->commit();

        if ($itemCode === 'range_ticket') {
            $radiusM = (isset($masterParams['radius_m']) && is_numeric($masterParams['radius_m']) && (float)$masterParams['radius_m'] > 0.0)
                ? ((float)$masterParams['radius_m'] == (float)(int)$masterParams['radius_m']
                    ? (int)$masterParams['radius_m']
                    : (float)$masterParams['radius_m'])
                : 200;

            echo json_encode([
                'status'    => 'success',
                'consumed'  => true,
                'item_code' => 'range_ticket',
                'remaining' => $remaining,
                'effect'    => [
                    'spot_id'       => $spotId,
                    'radius_m'      => $radiusM,
                    'expires_at'    => $expiresAt,
                    'remaining_sec' => $durationSec,
                ],
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        echo json_encode([
            'status'    => 'success',
            'consumed'  => true,
            'item_code' => 'peek_ticket',
            'remaining' => $remaining,
            'effect'    => [
                'spot_id'       => $spotId,
                'expires_at'    => $expiresAt,
                'remaining_sec' => $durationSec,
            ],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($itemCode === 'xp_boost') {
        if (progressGetActiveEffect($pdo, $userId, 'xp_boost', null) !== null) {
            $pdo->rollBack();
            http_response_code(409);
            echo json_encode([
                'status'  => 'error',
                'message' => '既にXPブーストが効果中です',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $remaining = itemsConsumeOne($pdo, $userId, $itemId, $itemName, null);
        $durationSec = (isset($masterParams['duration_sec']) && is_numeric($masterParams['duration_sec']) && (int)$masterParams['duration_sec'] > 0)
            ? (int)$masterParams['duration_sec']
            : 1800;
        $multiplier = (isset($masterParams['multiplier']) && is_numeric($masterParams['multiplier']) && (float)$masterParams['multiplier'] > 0.0)
            ? (float)$masterParams['multiplier']
            : 1.5;

        $expiresAt = itemsCreateEffect($pdo, $userId, $itemId, null, $rawMasterParams, $durationSec);
        $pdo->commit();

        echo json_encode([
            'status'    => 'success',
            'consumed'  => true,
            'item_code' => 'xp_boost',
            'remaining' => $remaining,
            'effect'    => [
                'multiplier'    => $multiplier,
                'expires_at'    => $expiresAt,
                'remaining_sec' => $durationSec,
            ],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($itemCode === 'hint_ticket') {
        $quizId = (isset($body['quiz_id']) && is_numeric($body['quiz_id'])) ? (int)$body['quiz_id'] : 0;
        if ($quizId <= 0) {
            $pdo->rollBack();
            http_response_code(400);
            echo json_encode([
                'status'  => 'error',
                'message' => 'クイズIDが不正です',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $stmtQuiz = $pdo->prepare('
            SELECT q.id, q.spot_id, q.correct_choice, s.latitude, s.longitude, s.checkin_radius_m
            FROM quizzes q
            INNER JOIN spots s ON s.id = q.spot_id
            WHERE q.id = :quiz_id
            LIMIT 1
        ');
        $stmtQuiz->execute([':quiz_id' => $quizId]);
        $quizRow = $stmtQuiz->fetch();

        if (!$quizRow) {
            $pdo->rollBack();
            http_response_code(400);
            echo json_encode([
                'status'  => 'error',
                'message' => '指定されたクイズが存在しません',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $stmtHintCheck = $pdo->prepare('
            SELECT eliminated_choice
            FROM quiz_hint_uses
            WHERE user_id = :user_id
              AND quiz_id = :quiz_id
            LIMIT 1
            FOR UPDATE
        ');
        $stmtHintCheck->execute([
            ':user_id' => $userId,
            ':quiz_id' => $quizId,
        ]);
        $existingHint = $stmtHintCheck->fetch();
        if ($existingHint) {
            $pdo->rollBack();
            http_response_code(409);
            echo json_encode([
                'status'            => 'error',
                'message'           => 'この設問では既にヒントを使っています',
                'eliminated_choice' => (int)$existingHint['eliminated_choice'],
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $quizSpotId = (int)$quizRow['spot_id'];
        if (isset($body['lat'], $body['lng']) && is_numeric($body['lat']) && is_numeric($body['lng'])) {
            $userLat = (float)$body['lat'];
            $userLng = (float)$body['lng'];
            if (
                !is_finite($userLat) || !is_finite($userLng) ||
                $userLat < -90.0 || $userLat > 90.0 ||
                $userLng < -180.0 || $userLng > 180.0
            ) {
                $pdo->rollBack();
                http_response_code(400);
                echo json_encode([
                    'status'  => 'error',
                    'message' => '位置情報が不正です',
                ], JSON_UNESCAPED_UNICODE);
                exit;
            }

            $baseRadius = ((float)($quizRow['checkin_radius_m'] ?? 0) > 0.0)
                ? (float)$quizRow['checkin_radius_m']
                : 50.0;
            $effectiveRadius = $baseRadius;
            $activeRange = progressGetActiveEffect($pdo, $userId, 'radius_expand', $quizSpotId);
            if ($activeRange !== null) {
                $ep = $activeRange['effect_params'];
                $effectiveRadius = (isset($ep['radius_m']) && is_numeric($ep['radius_m']) && (float)$ep['radius_m'] > 0.0)
                    ? (float)$ep['radius_m']
                    : 200.0;
            }

            $distance = calculateDistanceMeters(
                $userLat,
                $userLng,
                (float)$quizRow['latitude'],
                (float)$quizRow['longitude']
            );
            if ($distance > $effectiveRadius) {
                $pdo->rollBack();
                http_response_code(403);
                echo json_encode([
                    'status'  => 'error',
                    'message' => 'スポットの近くで挑戦中にのみヒントを使えます',
                ], JSON_UNESCAPED_UNICODE);
                exit;
            }
        }

        $remaining = itemsConsumeOne($pdo, $userId, $itemId, $itemName, $quizId);

        $correctChoice = (int)$quizRow['correct_choice'];
        $candidates = array_values(array_filter([1, 2, 3, 4], static fn (int $c): bool => $c !== $correctChoice));
        $eliminatedChoice = $candidates[random_int(0, count($candidates) - 1)];

        $stmtHintInsert = $pdo->prepare('
            INSERT INTO quiz_hint_uses (user_id, quiz_id, eliminated_choice)
            VALUES (:user_id, :quiz_id, :eliminated_choice)
        ');
        $stmtHintInsert->execute([
            ':user_id'           => $userId,
            ':quiz_id'           => $quizId,
            ':eliminated_choice' => (string)$eliminatedChoice,
        ]);

        $pdo->commit();

        echo json_encode([
            'status'            => 'success',
            'consumed'          => true,
            'item_code'         => 'hint_ticket',
            'remaining'         => $remaining,
            'quiz_id'           => $quizId,
            'eliminated_choice' => $eliminatedChoice,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $pdo->rollBack();
    http_response_code(400);
    echo json_encode([
        'status'  => 'error',
        'message' => '指定されたアイテムは使用できません',
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('items/use error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'アイテムの使用に失敗しました',
    ], JSON_UNESCAPED_UNICODE);
}
