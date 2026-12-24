<?php
declare(strict_types=1);

/**
 * スポットの座標・レビュー状況・メモの更新（ステージング専用・デバッグ ON 必須）。
 * 座標を更新し、要検討フラグ行があって status の明示がなければ status を adjusted にする。
 * status / note の更新は要検討フラグ行があるスポットのみ可能。
 * 変更は debug_audit_log（spot_update）に before/after と移動距離を記録する。
 */

require_once __DIR__ . '/../lib/debug_guard.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    debugNotFound();
}

[$pdo, $userId] = debugEndpointBoot();
debugRequireOn($pdo, $userId);

const SPOT_UPDATE_STATUSES = ['unreviewed', 'adjusted', 'accepted', 'recheck'];

/**
 * @param array<string, mixed> $payload
 */
function spotUpdateRespond(array $payload, int $httpStatus = 200): void
{
    http_response_code($httpStatus);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function spotUpdateFail(string $message, int $httpStatus = 400): void
{
    spotUpdateRespond(['status' => 'error', 'message' => $message], $httpStatus);
}

function spotUpdateStrLen(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

/**
 * ハーヴァサイン距離（m、小数第1位）。
 */
function spotUpdateDistanceM(float $lat1, float $lng1, float $lat2, float $lng2): float
{
    $r = 6371000.0;
    $phi1 = deg2rad($lat1);
    $phi2 = deg2rad($lat2);
    $dPhi = deg2rad($lat2 - $lat1);
    $dLam = deg2rad($lng2 - $lng1);
    $a = sin($dPhi / 2) ** 2 + cos($phi1) * cos($phi2) * sin($dLam / 2) ** 2;
    $c = 2 * atan2(sqrt($a), sqrt(max(0.0, 1 - $a)));
    return round($r * $c, 1);
}

/**
 * 一覧 API（spots.php）と同じ形式のスポット 1 件を返す。
 *
 * @return array<string, mixed>|null
 */
function spotUpdateFetchItem(PDO $pdo, int $spotId): ?array
{
    $stmt = $pdo->prepare('
        SELECT
            s.id, s.name, s.category, s.prefecture, s.city, s.latitude, s.longitude,
            f.verdict AS flag_verdict, f.reasons AS flag_reasons, f.status AS flag_status,
            f.original_latitude, f.original_longitude, f.note AS flag_note,
            f.reviewed_by, f.reviewed_at
        FROM spots s
        LEFT JOIN spot_review_flags f ON f.spot_id = s.id
        WHERE s.id = :id
        LIMIT 1
    ');
    $stmt->execute([':id' => $spotId]);
    $row = $stmt->fetch();
    if (!is_array($row)) {
        return null;
    }

    $flag = null;
    if ($row['flag_verdict'] !== null) {
        $reasons = json_decode((string)$row['flag_reasons'], true);
        $flag = [
            'verdict'            => (string)$row['flag_verdict'],
            'reasons'            => is_array($reasons) ? $reasons : [],
            'status'             => (string)$row['flag_status'],
            'original_latitude'  => (float)$row['original_latitude'],
            'original_longitude' => (float)$row['original_longitude'],
            'note'               => $row['flag_note'] !== null ? (string)$row['flag_note'] : null,
            'reviewed_by'        => $row['reviewed_by'] !== null ? (int)$row['reviewed_by'] : null,
            'reviewed_at'        => $row['reviewed_at'] !== null ? (string)$row['reviewed_at'] : null,
        ];
    }

    return [
        'id'         => (int)$row['id'],
        'name'       => (string)$row['name'],
        'category'   => (string)$row['category'],
        'prefecture' => $row['prefecture'] !== null ? (string)$row['prefecture'] : null,
        'city'       => $row['city'] !== null ? (string)$row['city'] : null,
        'latitude'   => (float)$row['latitude'],
        'longitude'  => (float)$row['longitude'],
        'flag'       => $flag,
    ];
}

// --- 入力検証 ---
$body = debugJsonBody();

$rawSpotId = $body['spot_id'] ?? null;
$spotId = null;
if (is_int($rawSpotId)) {
    $spotId = $rawSpotId;
} elseif (is_string($rawSpotId) && ctype_digit(trim($rawSpotId))) {
    $spotId = (int)trim($rawSpotId);
}
if ($spotId === null || $spotId <= 0) {
    spotUpdateFail('spot_id が不正です');
}

$hasLat = array_key_exists('latitude', $body);
$hasLng = array_key_exists('longitude', $body);
$newLat = null;
$newLng = null;
if ($hasLat !== $hasLng) {
    spotUpdateFail('latitude と longitude は両方指定してください');
}
if ($hasLat) {
    if (!is_numeric($body['latitude']) || !is_numeric($body['longitude'])) {
        spotUpdateFail('座標は数値で指定してください');
    }
    $newLat = (float)$body['latitude'];
    $newLng = (float)$body['longitude'];
    if (!is_finite($newLat) || !is_finite($newLng) || $newLat < -90.0 || $newLat > 90.0 || $newLng < -180.0 || $newLng > 180.0) {
        spotUpdateFail('座標が範囲外です');
    }
    // DB（DECIMAL(10,7)）と同じ精度に丸める
    $newLat = (float)sprintf('%.7F', $newLat);
    $newLng = (float)sprintf('%.7F', $newLng);
}

$hasStatus = array_key_exists('status', $body);
$newStatus = null;
if ($hasStatus) {
    if (!is_string($body['status']) || !in_array($body['status'], SPOT_UPDATE_STATUSES, true)) {
        spotUpdateFail('status が不正です');
    }
    $newStatus = $body['status'];
}

$hasNote = array_key_exists('note', $body);
$newNote = null;
if ($hasNote) {
    if ($body['note'] !== null && !is_string($body['note'])) {
        spotUpdateFail('note が不正です');
    }
    $newNote = $body['note'];
    if ($newNote !== null && spotUpdateStrLen($newNote) > 1000) {
        spotUpdateFail('note は1000文字以内で指定してください');
    }
}

if (!$hasLat && !$hasStatus && !$hasNote) {
    spotUpdateFail('更新内容がありません');
}

// --- 更新 ---
$detail = null;
try {
    $pdo->beginTransaction();

    $stmtSpot = $pdo->prepare('SELECT id, latitude, longitude FROM spots WHERE id = :id LIMIT 1 FOR UPDATE');
    $stmtSpot->execute([':id' => $spotId]);
    $spot = $stmtSpot->fetch();
    if (!is_array($spot)) {
        $pdo->rollBack();
        spotUpdateFail('スポットが見つかりません', 404);
    }

    $stmtFlag = $pdo->prepare('SELECT status, note FROM spot_review_flags WHERE spot_id = :id LIMIT 1 FOR UPDATE');
    $stmtFlag->execute([':id' => $spotId]);
    $flag = $stmtFlag->fetch();
    $hasFlag = is_array($flag);

    if (!$hasFlag && ($hasStatus || $hasNote)) {
        $pdo->rollBack();
        spotUpdateFail('要検討フラグのないスポットはレビュー状況・メモを更新できません');
    }

    $oldLat = (float)$spot['latitude'];
    $oldLng = (float)$spot['longitude'];
    $oldStatus = $hasFlag ? (string)$flag['status'] : null;
    $oldNote = $hasFlag && $flag['note'] !== null ? (string)$flag['note'] : null;

    $coordsChanged = $hasLat && ($newLat !== $oldLat || $newLng !== $oldLng);
    $movedM = null;
    if ($coordsChanged) {
        $stmtMove = $pdo->prepare('UPDATE spots SET latitude = :lat, longitude = :lng WHERE id = :id');
        $stmtMove->execute([
            ':lat' => sprintf('%.7F', $newLat),
            ':lng' => sprintf('%.7F', $newLng),
            ':id'  => $spotId,
        ]);
        $movedM = spotUpdateDistanceM($oldLat, $oldLng, (float)$newLat, (float)$newLng);
    }

    // 座標を変更し、status の明示がなければ adjusted にする（明示があればそれが優先）
    $targetStatus = $oldStatus;
    if ($hasStatus) {
        $targetStatus = $newStatus;
    } elseif ($coordsChanged && $hasFlag) {
        $targetStatus = 'adjusted';
    }
    $targetNote = $hasNote ? $newNote : $oldNote;

    if ($hasFlag && ($targetStatus !== $oldStatus || $targetNote !== $oldNote)) {
        $stmtReview = $pdo->prepare('
            UPDATE spot_review_flags
            SET status = :status, note = :note, reviewed_by = :reviewed_by, reviewed_at = NOW()
            WHERE spot_id = :id
        ');
        $stmtReview->execute([
            ':status'      => $targetStatus,
            ':note'        => $targetNote,
            ':reviewed_by' => $userId,
            ':id'          => $spotId,
        ]);
    }

    $pdo->commit();

    $detail = [
        'before' => ['latitude' => $oldLat, 'longitude' => $oldLng, 'status' => $oldStatus, 'note' => $oldNote],
        'after'  => [
            'latitude'  => $coordsChanged ? $newLat : $oldLat,
            'longitude' => $coordsChanged ? $newLng : $oldLng,
            'status'    => $targetStatus,
            'note'      => $targetNote,
        ],
        'moved_m' => $movedM,
    ];
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('debug/spot_update.php error: ' . $e->getMessage());
    spotUpdateFail('スポットの更新に失敗しました', 500);
}

debugAudit($pdo, $userId, 'spot_update', 'spot:' . $spotId, $detail);

try {
    $item = spotUpdateFetchItem($pdo, $spotId);
} catch (Throwable $e) {
    error_log('debug/spot_update.php fetch error: ' . $e->getMessage());
    $item = null;
}
if ($item === null) {
    spotUpdateFail('更新後のスポット取得に失敗しました', 500);
}

spotUpdateRespond(['status' => 'ok', 'spot' => $item]);
