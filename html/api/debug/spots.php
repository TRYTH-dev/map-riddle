<?php
declare(strict_types=1);

/**
 * スポット一覧＋要検討フラグ＋レビュー状況（ステージング専用・デバッグ ON 必須）。
 * 要検討フラグは spot_review_flags（2026-12-19 回帰の非 PASS 137 件）で管理する。
 * 並び順: 未確認(unreviewed)の FAIL → 未確認の WARN → その他、各グループ内は spot id 昇順。
 *
 * クエリ（すべて任意）: verdict(FAIL|WARN) / status(unreviewed|adjusted|accepted|recheck) /
 *   flagged(1) / q(スポット名の部分一致) / prefecture(完全一致)
 */

require_once __DIR__ . '/../lib/debug_guard.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    debugNotFound();
}

[$pdo, $userId] = debugEndpointBoot();
debugRequireOn($pdo, $userId);

const SPOTS_VERDICTS = ['FAIL', 'WARN'];
const SPOTS_STATUSES = ['unreviewed', 'adjusted', 'accepted', 'recheck'];

function spotsError(string $message): void
{
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * 1 行（spots + LEFT JOIN spot_review_flags）を API 出力形式へ変換する。
 *
 * @param array<string, mixed> $row
 * @return array<string, mixed>
 */
function spotsFormatRow(array $row): array
{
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
$where = [];
$params = [];

$verdict = isset($_GET['verdict']) && is_string($_GET['verdict']) ? trim($_GET['verdict']) : '';
if ($verdict !== '') {
    if (!in_array($verdict, SPOTS_VERDICTS, true)) {
        spotsError('verdict が不正です');
    }
    $where[] = 'f.verdict = :verdict';
    $params[':verdict'] = $verdict;
}

$status = isset($_GET['status']) && is_string($_GET['status']) ? trim($_GET['status']) : '';
if ($status !== '') {
    if (!in_array($status, SPOTS_STATUSES, true)) {
        spotsError('status が不正です');
    }
    $where[] = 'f.status = :status';
    $params[':status'] = $status;
}

if (isset($_GET['flagged']) && $_GET['flagged'] === '1') {
    $where[] = 'f.spot_id IS NOT NULL';
}

$q = isset($_GET['q']) && is_string($_GET['q']) ? trim($_GET['q']) : '';
if ($q !== '') {
    $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q);
    $where[] = "s.name LIKE :q ESCAPE '\\\\'";
    $params[':q'] = '%' . $escaped . '%';
}

$prefecture = isset($_GET['prefecture']) && is_string($_GET['prefecture']) ? trim($_GET['prefecture']) : '';
if ($prefecture !== '') {
    $where[] = 's.prefecture = :prefecture';
    $params[':prefecture'] = $prefecture;
}

try {
    // --- サマリ（絞り込みなしの全体件数） ---
    $totalSpots = (int)$pdo->query('SELECT COUNT(*) FROM spots')->fetchColumn();
    $flaggedCount = (int)$pdo->query('SELECT COUNT(*) FROM spot_review_flags')->fetchColumn();
    $byStatus = array_fill_keys(SPOTS_STATUSES, 0);
    foreach ($pdo->query('SELECT status, COUNT(*) AS c FROM spot_review_flags GROUP BY status')->fetchAll() as $r) {
        if (array_key_exists((string)$r['status'], $byStatus)) {
            $byStatus[(string)$r['status']] = (int)$r['c'];
        }
    }

    // --- 一覧 ---
    $sql = '
        SELECT
            s.id, s.name, s.category, s.prefecture, s.city, s.latitude, s.longitude,
            f.verdict AS flag_verdict, f.reasons AS flag_reasons, f.status AS flag_status,
            f.original_latitude, f.original_longitude, f.note AS flag_note,
            f.reviewed_by, f.reviewed_at
        FROM spots s
        LEFT JOIN spot_review_flags f ON f.spot_id = s.id
    ';
    if ($where !== []) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= "
        ORDER BY
            CASE
                WHEN f.status = 'unreviewed' AND f.verdict = 'FAIL' THEN 0
                WHEN f.status = 'unreviewed' AND f.verdict = 'WARN' THEN 1
                ELSE 2
            END ASC,
            s.id ASC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    $spots = [];
    foreach ($stmt->fetchAll() as $row) {
        $spots[] = spotsFormatRow($row);
    }
} catch (Throwable $e) {
    error_log('debug/spots.php error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'スポット一覧の取得に失敗しました'], JSON_UNESCAPED_UNICODE);
    exit;
}

echo json_encode([
    'status'  => 'ok',
    'summary' => [
        'total_spots' => $totalSpots,
        'flagged'     => $flaggedCount,
        'by_status'   => $byStatus,
    ],
    'spots'   => $spots,
], JSON_UNESCAPED_UNICODE);
