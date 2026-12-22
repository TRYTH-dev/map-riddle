<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/spot_master.php';
require_once __DIR__ . '/lib/progress.php';
require_once __DIR__ . '/lib/bonus.php';

/**
 * 地方（9区分）と47都道府県（JISコード順）の並び順マップを返す
 *
 * @return array<string, array{region: string, region_index: int, prefecture_code: int}>
 */
function mypageGetPrefectureOrderMap(): array
{
    static $map = null;
    if ($map !== null) {
        return $map;
    }

    $regions = [
        '北海道' => ['北海道'],
        '東北'   => ['青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県'],
        '関東'   => ['茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県'],
        '中部'   => ['新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県'],
        '近畿'   => ['三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県'],
        '中国'   => ['鳥取県', '島根県', '岡山県', '広島県', '山口県'],
        '四国'   => ['徳島県', '香川県', '愛媛県', '高知県'],
        '九州'   => ['福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県'],
        '沖縄'   => ['沖縄県'],
    ];

    $map = [];
    $jisCode = 1;
    $regionIndex = 0;
    foreach ($regions as $region => $prefectures) {
        foreach ($prefectures as $prefecture) {
            $map[$prefecture] = [
                'region'          => $region,
                'region_index'    => $regionIndex,
                'prefecture_code' => $jisCode++,
            ];
        }
        $regionIndex++;
    }

    return $map;
}

/**
 * DB列優先＋stamp_metaフォールバックで prefecture / city を解決する
 *
 * @param array<string, mixed> $row
 * @param array<int, array<string, mixed>> $metaMap
 * @return array{prefecture: string, city: string}
 */
function mypageResolveSpotGeo(array $row, array $metaMap, bool $hasGeo): array
{
    $spotId = (int)($row['spot_id'] ?? $row['id'] ?? 0);
    $meta = (isset($metaMap[$spotId]) && is_array($metaMap[$spotId])) ? $metaMap[$spotId] : null;

    $prefecture = '';
    if ($hasGeo && isset($row['prefecture']) && trim((string)$row['prefecture']) !== '') {
        $prefecture = trim((string)$row['prefecture']);
    } elseif ($meta !== null && isset($meta['prefecture'])) {
        $prefecture = trim((string)$meta['prefecture']);
    }

    $city = '';
    if ($hasGeo && isset($row['city']) && trim((string)$row['city']) !== '') {
        $city = trim((string)$row['city']);
    } elseif ($meta !== null && isset($meta['city'])) {
        $city = trim((string)$meta['city']);
    }

    return [
        'prefecture' => $prefecture,
        'city'       => $city,
    ];
}

/**
 * スポット詳細エントリを既存デフォルト応答と同じ集計ロジックで構築する
 *
 * @param array<string, mixed> $spot
 * @param array<int, array<int, array<string, mixed>>> $quizLogsByQuiz
 * @return array<string, mixed>
 */
function mypageBuildSpotDetailEntry(array $spot, array $quizLogsByQuiz): array
{
    $qTotal = count($spot['quizzes']);
    $qCorrect = 0;
    $qAnswered = 0;
    $spotLastDate = null;
    $maxAttempts = 0;
    $minCorrectAttempts = null;
    $sumBestEarned = 0;

    foreach ($spot['quizzes'] as $q) {
        $qid = (int)$q['quiz_id'];
        $logs = $quizLogsByQuiz[$qid] ?? [];

        if (!empty($q['answered'])) {
            $qAnswered++;
        }
        if (!empty($q['is_correct'])) {
            $qCorrect++;
        }
        if ((int)$q['attempt_count'] > $maxAttempts) {
            $maxAttempts = (int)$q['attempt_count'];
        }
        $sumBestEarned += (int)$q['best_earned'];

        $correctTimes = 0;
        foreach ($logs as $lg) {
            if ((int)$lg['is_correct'] === 1) {
                $correctTimes++;
            }
        }
        if ($minCorrectAttempts === null || $correctTimes < $minCorrectAttempts) {
            $minCorrectAttempts = $correctTimes;
        }

        if (!empty($q['last_date']) && (!$spotLastDate || $q['last_date'] > $spotLastDate)) {
            $spotLastDate = $q['last_date'];
        }
    }

    $score = $sumBestEarned > 0
        ? min(100, $sumBestEarned)
        : ($qTotal > 0 ? (int)round(($qCorrect / $qTotal) * 100) : 0);

    $passed = ($qTotal > 0 && $qCorrect === $qTotal);
    $takenCount = $maxAttempts;
    $achievedCount = ($qTotal > 0 && $minCorrectAttempts !== null) ? $minCorrectAttempts : 0;

    return [
        'spot_id'        => (int)$spot['spot_id'],
        'spot_name'      => (string)$spot['spot_name'],
        'city'           => (string)($spot['city'] ?? ''),
        'category'       => (string)($spot['category'] ?? ''),
        'has_badge'      => (bool)($spot['has_badge'] ?? false),
        'quizzes'        => $spot['quizzes'],
        'total_count'    => $qTotal,
        'correct_count'  => $qCorrect,
        'answered_count' => $qAnswered,
        'score'          => $score,
        'passed'         => $passed,
        'achieved_count' => $achievedCount,
        'taken_count'    => $takenCount,
        'last_date'      => $spotLastDate ? date('Y/m/d', strtotime((string)$spotLastDate)) : null,
    ];
}

try {
    $pdo = getDbConnection();

    // 1. ユーザーIDの特定（email最優先 → セッションID → GETパラメータ）
    $userId = null;
    $email = $_SESSION['user']['email'] ?? $_SESSION['email'] ?? null;
    if (!empty($email)) {
        $stmtU = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $stmtU->execute([':email' => trim((string)$email)]);
        $uRow = $stmtU->fetch();
        if ($uRow && isset($uRow['id'])) {
            $userId = (int)$uRow['id'];
            $_SESSION['user_id'] = $userId;
        }
    }

    if ($userId === null) {
        foreach ([
            $_SESSION['user']['id'] ?? null,
            $_SESSION['user_id'] ?? null,
            $_SESSION['id'] ?? null,
        ] as $candidateId) {
            if ($candidateId !== null && $candidateId !== '' && is_numeric($candidateId) && (int)$candidateId > 0) {
                $userId = (int)$candidateId;
                break;
            }
        }
    }

    if ($userId === null && !empty($_GET['user_id']) && is_numeric($_GET['user_id']) && (int)$_GET['user_id'] > 0) {
        $userId = (int)$_GET['user_id'];
    }

    if ($userId === null && !empty($_GET['email'])) {
        $stmtU = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $stmtU->execute([':email' => trim((string)$_GET['email'])]);
        $uRow = $stmtU->fetch();
        if ($uRow && isset($uRow['id'])) {
            $userId = (int)$uRow['id'];
        }
    }

    $progress = null;
    if ($userId !== null) {
        $stmtUserExists = $pdo->prepare('SELECT 1 FROM users WHERE id = :id LIMIT 1');
        $stmtUserExists->execute([':id' => $userId]);
        if ($stmtUserExists->fetchColumn() !== false) {
            $progress = progressBuildSummary($pdo, $userId);
        }
    }

    $mode = isset($_GET['mode']) ? trim((string)$_GET['mode']) : '';

    if ($mode === 'summary') {
        $hasGeo = spotMasterHasGeoColumns($pdo);
        $metaMap = spotMasterLoadMeta();
        $orderMap = mypageGetPrefectureOrderMap();

        $geoSelect = $hasGeo ? ', prefecture, city' : '';
        $spotRows = $pdo->query("SELECT id, category{$geoSelect} FROM spots ORDER BY id ASC")->fetchAll();

        $earnedSpotIds = [];
        if ($userId) {
            $stmtB = $pdo->prepare('SELECT DISTINCT spot_id FROM user_badges WHERE user_id = ?');
            $stmtB->execute([$userId]);
            foreach ($stmtB->fetchAll() as $bRow) {
                $earnedSpotIds[(int)$bRow['spot_id']] = true;
            }
        }

        $quizCountBySpot = [];
        foreach ($pdo->query('SELECT spot_id, COUNT(*) AS total_quizzes FROM quizzes GROUP BY spot_id')->fetchAll() as $qRow) {
            $quizCountBySpot[(int)$qRow['spot_id']] = (int)$qRow['total_quizzes'];
        }

        $correctCountBySpot = [];
        if ($userId) {
            $stmtC = $pdo->prepare('
                SELECT q.spot_id, COUNT(DISTINCT ql.quiz_id) AS correct_quizzes
                FROM quiz_logs ql
                INNER JOIN quizzes q ON q.id = ql.quiz_id
                WHERE ql.user_id = ? AND ql.is_correct = 1
                GROUP BY q.spot_id
            ');
            $stmtC->execute([$userId]);
            foreach ($stmtC->fetchAll() as $cRow) {
                $correctCountBySpot[(int)$cRow['spot_id']] = (int)$cRow['correct_quizzes'];
            }
        }

        $totalSpots = 0;
        $earnedSpots = 0;
        $totalQuizzes = 0;
        $correctQuizzes = 0;
        $prefMap = [];
        $catMap = [];

        foreach ($spotRows as $sRow) {
            $spotId = (int)$sRow['id'];
            $hasBadge = isset($earnedSpotIds[$spotId]);
            $spotQuizTotal = $quizCountBySpot[$spotId] ?? 0;
            $spotQuizCorrect = min($spotQuizTotal, $correctCountBySpot[$spotId] ?? 0);

            $totalSpots++;
            if ($hasBadge) {
                $earnedSpots++;
            }
            $totalQuizzes += $spotQuizTotal;
            $correctQuizzes += $spotQuizCorrect;

            $geo = mypageResolveSpotGeo($sRow, $metaMap, $hasGeo);
            $prefName = $geo['prefecture'] !== '' ? $geo['prefecture'] : 'その他';
            $orderInfo = $orderMap[$prefName] ?? [
                'region'          => 'その他',
                'region_index'    => 99,
                'prefecture_code' => 999,
            ];

            if (!isset($prefMap[$prefName])) {
                $prefMap[$prefName] = [
                    'prefecture'      => $prefName,
                    'region'          => $orderInfo['region'],
                    'region_index'    => $orderInfo['region_index'],
                    'prefecture_code' => $orderInfo['prefecture_code'],
                    'total_spots'     => 0,
                    'earned_spots'    => 0,
                    'total_quizzes'   => 0,
                    'correct_quizzes' => 0,
                ];
            }
            $prefMap[$prefName]['total_spots']++;
            if ($hasBadge) {
                $prefMap[$prefName]['earned_spots']++;
            }
            $prefMap[$prefName]['total_quizzes'] += $spotQuizTotal;
            $prefMap[$prefName]['correct_quizzes'] += $spotQuizCorrect;

            $catName = trim((string)($sRow['category'] ?? ''));
            if ($catName === '') {
                $catName = 'その他';
            }
            if (!isset($catMap[$catName])) {
                $catMap[$catName] = [
                    'category'        => $catName,
                    'total_spots'     => 0,
                    'earned_spots'    => 0,
                    'total_quizzes'   => 0,
                    'correct_quizzes' => 0,
                ];
            }
            $catMap[$catName]['total_spots']++;
            if ($hasBadge) {
                $catMap[$catName]['earned_spots']++;
            }
            $catMap[$catName]['total_quizzes'] += $spotQuizTotal;
            $catMap[$catName]['correct_quizzes'] += $spotQuizCorrect;
        }

        $prefectures = array_values($prefMap);
        foreach ($prefectures as &$prefEntry) {
            $prefEntry['spot_rate'] = $prefEntry['total_spots'] > 0
                ? (int)round(($prefEntry['earned_spots'] / $prefEntry['total_spots']) * 100)
                : 0;
            $prefEntry['quiz_rate'] = $prefEntry['total_quizzes'] > 0
                ? (int)round(($prefEntry['correct_quizzes'] / $prefEntry['total_quizzes']) * 100)
                : 0;
        }
        unset($prefEntry);

        usort($prefectures, static function (array $a, array $b): int {
            if ($a['region_index'] !== $b['region_index']) {
                return $a['region_index'] <=> $b['region_index'];
            }
            if ($a['prefecture_code'] !== $b['prefecture_code']) {
                return $a['prefecture_code'] <=> $b['prefecture_code'];
            }
            return strcmp($a['prefecture'], $b['prefecture']);
        });

        $categories = array_values($catMap);
        foreach ($categories as &$catEntry) {
            $catEntry['rate'] = $catEntry['total_quizzes'] > 0
                ? (int)round(($catEntry['correct_quizzes'] / $catEntry['total_quizzes']) * 100)
                : 0;
        }
        unset($catEntry);

        echo json_encode([
            'status'      => 'ok',
            'mode'        => 'summary',
            'logged_in'   => (bool)$userId,
            'user_id'     => $userId,
            'national'    => [
                'total_spots'     => $totalSpots,
                'earned_spots'    => $earnedSpots,
                'spot_rate'       => $totalSpots > 0 ? (int)round(($earnedSpots / $totalSpots) * 100) : 0,
                'total_quizzes'   => $totalQuizzes,
                'correct_quizzes' => $correctQuizzes,
                'quiz_rate'       => $totalQuizzes > 0 ? (int)round(($correctQuizzes / $totalQuizzes) * 100) : 0,
            ],
            'prefectures' => $prefectures,
            'categories'  => $categories,
            'progress'    => $progress,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($mode === 'detail') {
        $prefectureParam = isset($_GET['prefecture']) ? trim((string)$_GET['prefecture']) : '';
        if (
            $prefectureParam === ''
            || mb_strlen($prefectureParam, 'UTF-8') > 30
            || preg_match('/[\x00-\x1F\x7F]/', $prefectureParam)
        ) {
            echo json_encode([
                'status'          => 'ok',
                'mode'            => 'detail',
                'logged_in'       => (bool)$userId,
                'user_id'         => $userId,
                'prefecture'      => '',
                'total_spots'     => 0,
                'earned_spots'    => 0,
                'total_quizzes'   => 0,
                'correct_quizzes' => 0,
                'rate'            => 0,
                'spots'           => [],
                'progress'        => $progress,
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $hasGeo = spotMasterHasGeoColumns($pdo);
        $metaMap = spotMasterLoadMeta();

        $fallbackSpotIds = [];
        foreach ($metaMap as $metaSpotId => $meta) {
            if (is_array($meta) && trim((string)($meta['prefecture'] ?? '')) === $prefectureParam) {
                $fallbackSpotIds[] = (int)$metaSpotId;
            }
        }

        $detailRows = [];
        if ($hasGeo) {
            if (!empty($fallbackSpotIds)) {
                $placeholders = implode(',', array_fill(0, count($fallbackSpotIds), '?'));
                $stmtD = $pdo->prepare("
                    SELECT
                        s.id AS spot_id,
                        s.name AS spot_name,
                        s.category,
                        s.prefecture,
                        s.city,
                        q.id AS quiz_id,
                        q.question_order,
                        q.question_text
                    FROM spots s
                    LEFT JOIN quizzes q ON s.id = q.spot_id
                    WHERE s.prefecture = ?
                       OR ((s.prefecture IS NULL OR TRIM(s.prefecture) = '') AND s.id IN ({$placeholders}))
                    ORDER BY s.id ASC, q.question_order ASC
                ");
                $stmtD->execute(array_merge([$prefectureParam], $fallbackSpotIds));
                $detailRows = $stmtD->fetchAll();
            } else {
                $stmtD = $pdo->prepare("
                    SELECT
                        s.id AS spot_id,
                        s.name AS spot_name,
                        s.category,
                        s.prefecture,
                        s.city,
                        q.id AS quiz_id,
                        q.question_order,
                        q.question_text
                    FROM spots s
                    LEFT JOIN quizzes q ON s.id = q.spot_id
                    WHERE s.prefecture = ?
                    ORDER BY s.id ASC, q.question_order ASC
                ");
                $stmtD->execute([$prefectureParam]);
                $detailRows = $stmtD->fetchAll();
            }
        } elseif (!empty($fallbackSpotIds)) {
            $placeholders = implode(',', array_fill(0, count($fallbackSpotIds), '?'));
            $stmtD = $pdo->prepare("
                SELECT
                    s.id AS spot_id,
                    s.name AS spot_name,
                    s.category,
                    q.id AS quiz_id,
                    q.question_order,
                    q.question_text
                FROM spots s
                LEFT JOIN quizzes q ON s.id = q.spot_id
                WHERE s.id IN ({$placeholders})
                ORDER BY s.id ASC, q.question_order ASC
            ");
            $stmtD->execute($fallbackSpotIds);
            $detailRows = $stmtD->fetchAll();
        }

        $matchedSpotIds = [];
        $matchedQuizIds = [];
        foreach ($detailRows as $dRow) {
            $sid = (int)$dRow['spot_id'];
            $matchedSpotIds[$sid] = true;
            if ($dRow['quiz_id'] !== null) {
                $matchedQuizIds[(int)$dRow['quiz_id']] = true;
            }
        }

        $quizLogsByQuiz = [];
        if ($userId && !empty($matchedQuizIds)) {
            $quizIdList = array_keys($matchedQuizIds);
            $qPlaceholders = implode(',', array_fill(0, count($quizIdList), '?'));
            $stmtL = $pdo->prepare("
                SELECT quiz_id, is_correct, score_earned, answered_at
                FROM quiz_logs
                WHERE user_id = ? AND quiz_id IN ({$qPlaceholders})
                ORDER BY answered_at ASC, id ASC
            ");
            $stmtL->execute(array_merge([$userId], $quizIdList));
            foreach ($stmtL->fetchAll() as $log) {
                $qid = (int)$log['quiz_id'];
                $quizLogsByQuiz[$qid][] = $log;
            }
        }

        $earnedSpotIds = [];
        if ($userId && !empty($matchedSpotIds)) {
            $spotIdList = array_keys($matchedSpotIds);
            $sPlaceholders = implode(',', array_fill(0, count($spotIdList), '?'));
            $stmtB = $pdo->prepare("SELECT DISTINCT spot_id FROM user_badges WHERE user_id = ? AND spot_id IN ({$sPlaceholders})");
            $stmtB->execute(array_merge([$userId], $spotIdList));
            foreach ($stmtB->fetchAll() as $bRow) {
                $earnedSpotIds[(int)$bRow['spot_id']] = true;
            }
        }

        $spotsMap = [];
        foreach ($detailRows as $dRow) {
            $spotId = (int)$dRow['spot_id'];
            if (!isset($spotsMap[$spotId])) {
                $geo = mypageResolveSpotGeo($dRow, $metaMap, $hasGeo);
                $spotsMap[$spotId] = [
                    'spot_id'   => $spotId,
                    'spot_name' => (string)$dRow['spot_name'],
                    'city'      => $geo['city'],
                    'category'  => (string)($dRow['category'] ?? ''),
                    'has_badge' => isset($earnedSpotIds[$spotId]),
                    'quizzes'   => [],
                ];
            }

            if ($dRow['quiz_id'] !== null) {
                $qid = (int)$dRow['quiz_id'];
                $logs = $quizLogsByQuiz[$qid] ?? [];
                $answered = count($logs) > 0;
                $isCorrect = false;
                $bestEarned = 0;
                $lastDate = null;

                foreach ($logs as $lg) {
                    if ((int)$lg['is_correct'] === 1) {
                        $isCorrect = true;
                    }
                    if ((int)$lg['score_earned'] > $bestEarned) {
                        $bestEarned = (int)$lg['score_earned'];
                    }
                    if (!empty($lg['answered_at'])) {
                        $lastDate = $lg['answered_at'];
                    }
                }

                $spotsMap[$spotId]['quizzes'][] = [
                    'quiz_id'        => $qid,
                    'question_order' => (int)$dRow['question_order'],
                    'question_text'  => $dRow['question_text'],
                    'answered'       => $answered,
                    'is_correct'     => $isCorrect,
                    'attempt_count'  => count($logs),
                    'best_earned'    => $bestEarned,
                    'last_date'      => $lastDate,
                ];
            }
        }

        $spotsList = [];
        $prefTotalSpots = 0;
        $prefEarnedSpots = 0;
        $prefTotalQuizzes = 0;
        $prefCorrectQuizzes = 0;

        foreach ($spotsMap as $spot) {
            $entry = mypageBuildSpotDetailEntry($spot, $quizLogsByQuiz);
            $spotsList[] = $entry;
            $prefTotalSpots++;
            if ($entry['has_badge']) {
                $prefEarnedSpots++;
            }
            $prefTotalQuizzes += $entry['total_count'];
            $prefCorrectQuizzes += $entry['correct_count'];
        }

        $prefRate = $prefTotalQuizzes > 0
            ? (int)round(($prefCorrectQuizzes / $prefTotalQuizzes) * 100)
            : 0;

        echo json_encode([
            'status'          => 'ok',
            'mode'            => 'detail',
            'logged_in'       => (bool)$userId,
            'user_id'         => $userId,
            'prefecture'      => $prefectureParam,
            'total_spots'     => $prefTotalSpots,
            'earned_spots'    => $prefEarnedSpots,
            'total_quizzes'   => $prefTotalQuizzes,
            'correct_quizzes' => $prefCorrectQuizzes,
            'rate'            => $prefRate,
            'spots'           => $spotsList,
            'progress'        => $progress,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // 2. スポット＆クイズ一覧の取得（spots.category をエリア名として使用）
    $rows = $pdo->query("
        SELECT
            s.id AS spot_id,
            s.name AS spot_name,
            s.category AS area_name,
            q.id AS quiz_id,
            q.question_order,
            q.question_text
        FROM spots s
        LEFT JOIN quizzes q ON s.id = q.spot_id
        ORDER BY s.id ASC, q.question_order ASC
    ")->fetchAll();

    // 3. quiz_logs からユーザーの解答履歴を取得
    $quizLogsByQuiz = []; // [quiz_id => list of log rows]
    if ($userId) {
        $stmtL = $pdo->prepare("
            SELECT quiz_id, is_correct, score_earned, answered_at
            FROM quiz_logs
            WHERE user_id = ?
            ORDER BY answered_at ASC, id ASC
        ");
        $stmtL->execute([$userId]);
        foreach ($stmtL->fetchAll() as $log) {
            $qid = (int)$log['quiz_id'];
            $quizLogsByQuiz[$qid][] = $log;
        }
    }

    // 4. エリア・スポット単位にグルーピング
    $areasMap = [];
    foreach ($rows as $row) {
        $areaName = $row['area_name'] ?: '観光エリア';
        $spotId   = (int)$row['spot_id'];

        if (!isset($areasMap[$areaName])) {
            $areasMap[$areaName] = [
                'area_name' => $areaName,
                'spots'     => [],
            ];
        }
        if (!isset($areasMap[$areaName]['spots'][$spotId])) {
            $areasMap[$areaName]['spots'][$spotId] = [
                'spot_id'   => $spotId,
                'spot_name' => $row['spot_name'],
                'quizzes'   => [],
            ];
        }

        if ($row['quiz_id'] !== null) {
            $qid = (int)$row['quiz_id'];
            $logs = $quizLogsByQuiz[$qid] ?? [];
            $answered = count($logs) > 0;
            $isCorrect = false;
            $bestEarned = 0;
            $lastDate = null;

            foreach ($logs as $lg) {
                if ((int)$lg['is_correct'] === 1) {
                    $isCorrect = true;
                }
                if ((int)$lg['score_earned'] > $bestEarned) {
                    $bestEarned = (int)$lg['score_earned'];
                }
                if (!empty($lg['answered_at'])) {
                    $lastDate = $lg['answered_at'];
                }
            }

            $areasMap[$areaName]['spots'][$spotId]['quizzes'][] = [
                'quiz_id'        => $qid,
                'question_order' => (int)$row['question_order'],
                'question_text'  => $row['question_text'],
                'answered'       => $answered,
                'is_correct'     => $isCorrect,
                'attempt_count'  => count($logs),
                'best_earned'    => $bestEarned,
                'last_date'      => $lastDate,
            ];
        }
    }

    // 5. スポット・エリア単位の集計（得点・達成回数・受験回数・達成率）
    $areas = [];
    $areaIndex = 1;
    foreach ($areasMap as $area) {
        $spotsList = [];
        $areaTotalQuizzes = 0;
        $areaCorrectQuizzes = 0;
        $areaLatestDate = null;

        foreach ($area['spots'] as $sp) {
            $qTotal = count($sp['quizzes']);
            $qCorrect = 0;
            $qAnswered = 0;
            $spotLastDate = null;
            $maxAttempts = 0;
            $minCorrectAttempts = null;
            $sumBestEarned = 0;

            foreach ($sp['quizzes'] as $q) {
                $qid = $q['quiz_id'];
                $logs = $quizLogsByQuiz[$qid] ?? [];

                if ($q['answered']) {
                    $qAnswered++;
                }
                if ($q['is_correct']) {
                    $qCorrect++;
                }
                if ($q['attempt_count'] > $maxAttempts) {
                    $maxAttempts = $q['attempt_count'];
                }
                $sumBestEarned += $q['best_earned'];

                // この問題を正解した回数
                $correctTimes = 0;
                foreach ($logs as $lg) {
                    if ((int)$lg['is_correct'] === 1) {
                        $correctTimes++;
                    }
                }
                if ($minCorrectAttempts === null || $correctTimes < $minCorrectAttempts) {
                    $minCorrectAttempts = $correctTimes;
                }

                if ($q['last_date'] && (!$spotLastDate || $q['last_date'] > $spotLastDate)) {
                    $spotLastDate = $q['last_date'];
                }
            }

            // 得点：score_earned が記録されていればその合計（上限100）、0の場合は正答割合から100点換算
            $score = $sumBestEarned > 0
                ? min(100, $sumBestEarned)
                : ($qTotal > 0 ? (int)round(($qCorrect / $qTotal) * 100) : 0);

            $passed = ($qTotal > 0 && $qCorrect === $qTotal);
            $takenCount = $maxAttempts;
            $achievedCount = ($qTotal > 0 && $minCorrectAttempts !== null) ? $minCorrectAttempts : 0;

            $areaTotalQuizzes += $qTotal;
            $areaCorrectQuizzes += $qCorrect;

            if ($spotLastDate && (!$areaLatestDate || $spotLastDate > $areaLatestDate)) {
                $areaLatestDate = $spotLastDate;
            }

            $spotsList[] = [
                'spot_id'        => $sp['spot_id'],
                'spot_name'      => $sp['spot_name'],
                'quizzes'        => $sp['quizzes'],
                'total_count'    => $qTotal,
                'correct_count'  => $qCorrect,
                'answered_count' => $qAnswered,
                'score'          => $score,
                'passed'         => $passed,
                'achieved_count' => $achievedCount,
                'taken_count'    => $takenCount,
                'last_date'      => $spotLastDate ? date('Y/m/d', strtotime($spotLastDate)) : null,
            ];
        }

        $rate = $areaTotalQuizzes > 0 ? (int)round(($areaCorrectQuizzes / $areaTotalQuizzes) * 100) : 0;

        $areas[] = [
            'area_num'        => $areaIndex++,
            'area_name'       => $area['area_name'],
            'total_quizzes'   => $areaTotalQuizzes,
            'correct_quizzes' => $areaCorrectQuizzes,
            'rate'            => $rate,
            'last_date'       => $areaLatestDate ? date('Y/m/d', strtotime($areaLatestDate)) : null,
            'spots'           => $spotsList,
        ];
    }

    $bonus = null;
    if ($userId !== null) {
        try {
            $bonus = bonusDisplaySummary($pdo, $userId);
        } catch (Throwable $e) {
            error_log('mypage_progress bonus error: ' . $e->getMessage());
        }
    }

    echo json_encode([
        'status'    => 'ok',
        'bonus'     => $bonus,
        'logged_in' => (bool)$userId,
        'user_id'   => $userId,
        'areas'     => $areas,
        'progress'  => $progress,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('mypage_progress error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'error'  => 'Query or processing failed',
        'detail' => $e->getMessage(),
    ], JSON_UNESCAPED_UNICODE);
}
