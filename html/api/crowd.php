<?php
declare(strict_types=1);

/**
 * api/crowd.php（Issue #293「マップ画面上に混雑状況確認」）
 *
 * 配置先: html/api/crowd.php
 * map.js の混雑レイヤーがONのときに取得する。
 *
 * 混雑度の考え方（要・チーム確認）:
 *   施設そのものの来場者数データは今のDBに無いため、
 *   「直近3時間にそのスポットでクイズに答えた／バッジを獲得した
 *     ユニークユーザー数」を混雑度の目安として使う。
 *   つまり表示は「観コレ利用者の最近の集まり具合」であって、
 *   施設公式の混雑情報ではない。凡例や説明文でもその旨を出すのが安全。
 *
 * レスポンス（map.js の混雑レイヤーが期待する形）:
 *   {
 *     "status": "ok",
 *     "updated_at": "2026-12-17T16:00:00+09:00",
 *     "window_hours": 3,
 *     "spots": [{ "spot_id": 1, "level": 2, "count": 3 }, ...]
 *   }
 *   level: 1=空いている / 2=やや混雑 / 3=混雑 / 4=非常に混雑
 *   全スポットを返すので、活動が無いスポットは level=1, count=0 になり
 *   「データなし」にはならない。
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=60');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'method not allowed'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/config/db.php';

// ---- 調整用定数（チームで決めて変えてよい）----
const CROWD_WINDOW_HOURS = 3;   // 直近何時間の活動を見るか
const CROWD_LEVEL2_MIN = 2;     // この人数以上で「やや混雑」
const CROWD_LEVEL3_MIN = 5;     // この人数以上で「混雑」
const CROWD_LEVEL4_MIN = 10;    // この人数以上で「非常に混雑」

function crowdLevel(int $count): int
{
    if ($count >= CROWD_LEVEL4_MIN) {
        return 4;
    }
    if ($count >= CROWD_LEVEL3_MIN) {
        return 3;
    }
    if ($count >= CROWD_LEVEL2_MIN) {
        return 2;
    }
    return 1;
}

try {
    $pdo = getDbConnection();

    // 直近の活動（クイズ回答 or バッジ獲得）をスポット×ユーザーで一意化して数える。
    // 1クエリで全スポット分を取るので N+1 にはならない。
    $sql = '
        SELECT
            s.id AS spot_id,
            COUNT(activity.user_id) AS active_users
        FROM spots s
        LEFT JOIN (
            SELECT q.spot_id AS spot_id, ql.user_id AS user_id
            FROM quiz_logs ql
            INNER JOIN quizzes q ON q.id = ql.quiz_id
            WHERE ql.answered_at >= NOW() - INTERVAL ' . CROWD_WINDOW_HOURS . ' HOUR
            UNION
            SELECT ub.spot_id AS spot_id, ub.user_id AS user_id
            FROM user_badges ub
            WHERE ub.acquired_at >= NOW() - INTERVAL ' . CROWD_WINDOW_HOURS . ' HOUR
        ) activity ON activity.spot_id = s.id
        GROUP BY s.id
        ORDER BY s.id ASC
    ';

    // CROWD_WINDOW_HOURS は int 定数なので、SQLへ直接埋め込んでも安全。
    // （MySQLのネイティブプリペアでは INTERVAL の中身をプレースホルダにできない）
    $stmt = $pdo->query($sql);

    $spots = [];
    foreach ($stmt->fetchAll() as $row) {
        $count = (int)($row['active_users'] ?? 0);
        $spots[] = [
            'spot_id' => (int)$row['spot_id'],
            'level'   => crowdLevel($count),
            'count'   => $count,
        ];
    }

    echo json_encode([
        'status'       => 'ok',
        'updated_at'   => (new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo')))->format(DateTimeInterface::ATOM),
        'window_hours' => CROWD_WINDOW_HOURS,
        'spots'        => $spots,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('crowd.php error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'spots'  => [],
    ], JSON_UNESCAPED_UNICODE);
}
