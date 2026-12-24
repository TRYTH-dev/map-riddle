<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

$spotId = isset($_GET['spot_id']) ? (int)$_GET['spot_id'] : 0;
if ($spotId <= 0) {
    http_response_code(400);
    echo json_encode(['error' => 'spot_id is required']);
    exit;
}

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/geo.php';
require_once __DIR__ . '/lib/progress.php';

/**
 * ユーザーの特定アイテム所持数を取得する（未所持・未登録時は0）。
 */
function getQuizzesItemCount(PDO $pdo, int $userId, string $itemCode): int
{
    $stmt = $pdo->prepare('
        SELECT COALESCE(ui.quantity, 0) AS qty
        FROM items i
        LEFT JOIN user_items ui
            ON ui.item_id = i.id
           AND ui.user_id = :user_id
        WHERE i.code = :code
        LIMIT 1
    ');
    $stmt->execute([
        ':user_id' => $userId,
        ':code'    => $itemCode,
    ]);
    $qty = $stmt->fetchColumn();

    return $qty !== false ? max(0, (int)$qty) : 0;
}

/**
 * 効果配列を応答用の expires_at / remaining_sec オブジェクトに変換する。
 *
 * @param array{id: int, expires_at: string}|null $effect
 * @return array{expires_at: string, remaining_sec: int}|null
 */
function getQuizzesFormatEffect(PDO $pdo, ?array $effect): ?array
{
    if ($effect === null) {
        return null;
    }

    $stmt = $pdo->prepare('SELECT GREATEST(0, TIMESTAMPDIFF(SECOND, NOW(), expires_at)) FROM user_item_effects WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => (int)$effect['id']]);
    $remainingSec = $stmt->fetchColumn();

    return [
        'expires_at'    => (string)$effect['expires_at'],
        'remaining_sec' => $remainingSec !== false ? max(0, (int)$remainingSec) : 0,
    ];
}

try {
    $pdo = getDbConnection();
} catch (Throwable $e) {
    error_log('get_quizzes DB error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'DB接続失敗'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $stmtSpot = $pdo->prepare('
        SELECT id, name, latitude, longitude, checkin_radius_m
        FROM spots
        WHERE id = :spot_id
        LIMIT 1
    ');
    $stmtSpot->execute([':spot_id' => $spotId]);
    $spotRow = $stmtSpot->fetch();

    if (!$spotRow) {
        echo json_encode([
            'status'             => 'success',
            'mode'               => 'challenge',
            'effective_radius_m' => 50,
            'base_radius_m'      => 50,
            'range_effect'       => null,
            'peek_effect'        => null,
            'boost_active'       => false,
            'hint_ticket_count'  => null,
            'quizzes'            => [],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $baseRadius = (isset($spotRow['checkin_radius_m']) && is_numeric($spotRow['checkin_radius_m']) && (float)$spotRow['checkin_radius_m'] > 0.0)
        ? (float)$spotRow['checkin_radius_m']
        : 50.0;

    $userId = progressResolveSessionUserId($pdo);
    $loggedIn = ($userId !== null);
    $email = $_SESSION['user']['email'] ?? $_SESSION['email'] ?? null;
    $isAdmin = (strtolower(trim((string)$email)) === 'tryth.dev@gmail.com');

    // ステージング・デバッグモード: 半径チェックをバイパス（debugIsOn() は本番では常に false）。
    require_once __DIR__ . '/lib/debug_guard.php';
    $debugBypass = $loggedIn && debugIsOn($pdo, (int)$userId);
    if ($debugBypass) {
        debugAudit($pdo, (int)$userId, 'radius_bypass', 'spot:' . $spotId, null);
    }

    $rangeEffect = $loggedIn ? progressGetActiveEffect($pdo, $userId, 'radius_expand', $spotId) : null;
    $peekEffect = $loggedIn ? progressGetActiveEffect($pdo, $userId, 'peek', $spotId) : null;
    $boostEffect = $loggedIn ? progressGetActiveEffect($pdo, $userId, 'xp_boost', null) : null;

    if ($rangeEffect !== null) {
        $ep = $rangeEffect['effect_params'];
        $challengeRadius = (isset($ep['radius_m']) && is_numeric($ep['radius_m']) && (float)$ep['radius_m'] > 0.0)
            ? (float)$ep['radius_m']
            : 200.0;
    } else {
        $challengeRadius = $baseRadius;
    }

    $distance = null;
    if (isset($_GET['lat'], $_GET['lng']) && is_numeric($_GET['lat']) && is_numeric($_GET['lng'])) {
        $userLat = (float)$_GET['lat'];
        $userLng = (float)$_GET['lng'];
        if (
            is_finite($userLat) && is_finite($userLng) &&
            $userLat >= -90.0 && $userLat <= 90.0 &&
            $userLng >= -180.0 && $userLng <= 180.0
        ) {
            $distance = calculateDistanceMeters(
                $userLat,
                $userLng,
                (float)$spotRow['latitude'],
                (float)$spotRow['longitude']
            );
        }
    }

    if ($isAdmin || $debugBypass) {
        $mode = 'challenge';
    } elseif ($distance !== null && $distance <= $challengeRadius) {
        $mode = 'challenge';
    } elseif ($peekEffect !== null) {
        $mode = 'peek';
    } elseif ($distance === null) {
        $peekCount = $loggedIn ? getQuizzesItemCount($pdo, $userId, 'peek_ticket') : 0;
        http_response_code(403);
        echo json_encode([
            'status'             => 'error',
            'error'              => 'location_required',
            'message'            => '位置情報が必要です',
            'peek_ticket_count'  => $peekCount,
            'logged_in'          => $loggedIn,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    } else {
        $peekCount = $loggedIn ? getQuizzesItemCount($pdo, $userId, 'peek_ticket') : 0;
        http_response_code(403);
        echo json_encode([
            'status'             => 'error',
            'error'              => 'out_of_range',
            'message'            => 'スポットから離れています',
            'distance_m'         => $distance,
            'effective_radius_m' => $challengeRadius,
            'peek_ticket_count'  => $peekCount,
            'logged_in'          => $loggedIn,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($mode === 'challenge') {
        if ($rangeEffect !== null) {
            $stmtSnapRange = $pdo->prepare('UPDATE user_item_effects SET quiz_started_at = NOW() WHERE id = :id');
            $stmtSnapRange->execute([':id' => (int)$rangeEffect['id']]);
        }
        if ($boostEffect !== null) {
            $stmtSnapBoost = $pdo->prepare('UPDATE user_item_effects SET quiz_started_at = NOW() WHERE id = :id');
            $stmtSnapBoost->execute([':id' => (int)$boostEffect['id']]);
        }
    }

    if ($loggedIn && $mode === 'challenge') {
        $stmt = $pdo->prepare('
            SELECT
                s.name AS spot_name,
                s.latitude,
                s.longitude,
                q.id,
                q.question_text,
                q.choice_1,
                q.choice_2,
                q.choice_3,
                q.choice_4,
                q.question_order,
                qhu.eliminated_choice
            FROM quizzes q
            INNER JOIN spots s ON q.spot_id = s.id
            LEFT JOIN quiz_hint_uses qhu
                ON qhu.quiz_id = q.id
               AND qhu.user_id = :user_id
            WHERE q.spot_id = :spot_id
            ORDER BY q.question_order ASC
        ');
        $stmt->execute([
            ':user_id' => $userId,
            ':spot_id' => $spotId,
        ]);
    } else {
        $stmt = $pdo->prepare('
            SELECT
                s.name AS spot_name,
                s.latitude,
                s.longitude,
                q.id,
                q.question_text,
                q.choice_1,
                q.choice_2,
                q.choice_3,
                q.choice_4,
                q.question_order
            FROM quizzes q
            INNER JOIN spots s ON q.spot_id = s.id
            WHERE q.spot_id = :spot_id
            ORDER BY q.question_order ASC
        ');
        $stmt->execute([':spot_id' => $spotId]);
    }

    $quizzes = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $hasHint = ($loggedIn && $mode === 'challenge' && isset($row['eliminated_choice']) && $row['eliminated_choice'] !== null);
        $quizzes[] = [
            'id'                     => (int)$row['id'],
            'spot_name'              => (string)$row['spot_name'],
            'latitude'               => (float)$row['latitude'],
            'longitude'              => (float)$row['longitude'],
            'question_text'          => (string)$row['question_text'],
            'choice_1'               => (string)$row['choice_1'],
            'choice_2'               => (string)$row['choice_2'],
            'choice_3'               => (string)$row['choice_3'],
            'choice_4'               => (string)$row['choice_4'],
            'question_order'         => (int)$row['question_order'],
            'hint_used'              => $hasHint,
            'hint_eliminated_choice' => $hasHint ? (int)$row['eliminated_choice'] : null,
        ];
    }

    echo json_encode([
        'status'             => 'success',
        'mode'               => $mode,
        'effective_radius_m' => $challengeRadius,
        'base_radius_m'      => $baseRadius,
        'range_effect'       => getQuizzesFormatEffect($pdo, $rangeEffect),
        'peek_effect'        => getQuizzesFormatEffect($pdo, $peekEffect),
        'boost_active'       => ($boostEffect !== null),
        'hint_ticket_count'  => $loggedIn ? getQuizzesItemCount($pdo, $userId, 'hint_ticket') : null,
        'quizzes'            => $quizzes,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('get_quizzes error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'クイズ取得に失敗しました'], JSON_UNESCAPED_UNICODE);
}
