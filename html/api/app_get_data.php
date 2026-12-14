<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// =========================================================================
// DB接続設定（既存の html/api/config/db.php を読み込み）
// =========================================================================
$configCandidates = [
    __DIR__ . '/config/db.php',
    __DIR__ . '/config/database.php',
    __DIR__ . '/config/config.php',
];

foreach ($configCandidates as $candidate) {
    if (file_exists($candidate)) {
        require_once $candidate;
        break;
    }
}

function resolvePdoConnection(): PDO
{
    if (isset($GLOBALS['pdo']) && $GLOBALS['pdo'] instanceof PDO) {
        return $GLOBALS['pdo'];
    }
    if (function_exists('getDbConnection')) {
        $conn = getDbConnection();
        if ($conn instanceof PDO) {
            return $conn;
        }
    }

    $host = defined('DB_HOST') ? DB_HOST : (getenv('DB_HOST') ?: 'db');
    $name = defined('DB_NAME') ? DB_NAME : (getenv('DB_NAME') ?: 'tryth_db');
    $user = defined('DB_USER') ? DB_USER : (getenv('DB_USER') ?: 'tryth_user');
    $pass = defined('DB_PASS') ? DB_PASS : (getenv('DB_PASS') ?: 'tryth_pass');

    $dsn = "mysql:host={$host};dbname={$name};charset=utf8mb4";
    return new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
}

/**
 * spots.badge_image_url が空の場合に、スポットID(1〜39)に対応するデフォルト画像パスを返す
 */
function resolveBadgeImagePath(int $spotId, ?string $dbImageUrl): string
{
    if ($dbImageUrl !== null && trim($dbImageUrl) !== '') {
        return trim($dbImageUrl);
    }

    $defaultMap = [
        1  => 'badgepng/01_神戸ポートタワー.png',
        2  => 'badgepng/02_メリケンパーク.png',
        3  => 'badgepng/03_ハーバーランド_umie.png',
        4  => 'badgepng/04_南京町.png',
        5  => 'badgepng/05_神戸旧居留地.png',
        6  => 'badgepng/06_生田神社.png',
        7  => 'badgepng/07_風見鶏の館.png',
        8  => 'badgepng/08_布引ハーブ園.png',
        9  => 'badgepng/09_神戸どうぶつ王国.png',
        10 => 'badgepng/10_摩耶山_掬星台.png',
        11 => 'badgepng/11_六甲ガーデンテラス.png',
        12 => 'badgepng/12_有馬温泉.png',
        13 => 'badgepng/13_須磨シーワールド.png',
        14 => 'badgepng/14_王子動物園.png',
        15 => 'badgepng/15_灘浜サイエンススクエア.png',
        16 => 'badgepng/16_神戸海洋博物館.png',
        17 => 'badgepng/17_萌黄の館.png',
        18 => 'badgepng/18_ラインの館.png',
        19 => 'badgepng/19_うろこの家.png',
        20 => 'badgepng/20_英国館.png',
        21 => 'badgepng/21_ベンの家.png',
        22 => 'badgepng/22_洋館長屋.png',
        23 => 'badgepng/23_山手八番館.png',
        24 => 'badgepng/24_北野外国人倶楽部.png',
        25 => 'badgepng/25_坂の上の異人館.png',
        26 => 'badgepng/26_トリックアート館.png',
        27 => 'badgepng/27_神戸北野美術館.png',
        28 => 'badgepng/28_オランダ館.png',
        29 => 'badgepng/29_デンマーク館.png',
        30 => 'badgepng/30_オーストリアの家.png',
        31 => 'badgepng/31_KOTO_no_HAKO_KOBE.png',
        32 => 'badgepng/32_アトア_atoa.png',
        33 => 'badgepng/33_市章山.png',
        34 => 'badgepng/34_錨山.png',
        35 => 'badgepng/35_堂徳山.png',
        36 => 'badgepng/36_青少年科学館.png',
        37 => 'badgepng/37_モザイク_mosaic.png',
        38 => 'badgepng/38_ハーバーセンター.png',
        39 => 'badgepng/39_プロメナ神戸.png',
    ];

    return $defaultMap[$spotId] ?? sprintf('badgepng/%02d_spot.png', $spotId);
}

/**
 * テーブル存在チェック（未作成テーブルがあってもエラーで落とさないため）
 */
function tableExists(PDO $pdo, string $tableName): bool
{
    $stmt = $pdo->prepare("
        SELECT COUNT(*) 
        FROM information_schema.tables 
        WHERE table_schema = DATABASE() AND table_name = :table_name
    ");
    $stmt->execute([':table_name' => $tableName]);
    return (int)$stmt->fetchColumn() > 0;
}

$type   = $_GET['type'] ?? 'spots';
$userId = isset($_GET['user_id']) ? (int)$_GET['user_id'] : 0;
$spotId = isset($_GET['spot_id']) ? (int)$_GET['spot_id'] : 0;

try {
    $pdo = resolvePdoConnection();

    switch ($type) {
        // -----------------------------------------------------------------
        // 1. 全スポット＋クイズ＋バッジ情報一覧を取得
        // GET /api/app_get_data.php?type=spots
        // -----------------------------------------------------------------
        case 'spots':
            $stmt = $pdo->query("
                SELECT
                    id,
                    name,
                    description,
                    category,
                    latitude,
                    longitude,
                    checkin_radius_m,
                    badge_name,
                    badge_image_url
                FROM spots
                ORDER BY id ASC
            ");
            $spots = $stmt->fetchAll();

            $quizStmt = $pdo->query("
                SELECT
                    id,
                    spot_id,
                    question_order,
                    question_text,
                    choice_1,
                    choice_2,
                    choice_3,
                    choice_4,
                    correct_choice,
                    explanation
                FROM quizzes
                ORDER BY spot_id ASC, question_order ASC
            ");
            $quizzes = $quizStmt->fetchAll();

            $quizzesBySpot = [];
            foreach ($quizzes as $q) {
                $q['id']             = (int)$q['id'];
                $q['spot_id']        = (int)$q['spot_id'];
                $q['question_order'] = (int)$q['question_order'];
                $q['correct_choice'] = (int)$q['correct_choice'];
                $quizzesBySpot[$q['spot_id']][] = $q;
            }

            foreach ($spots as &$spot) {
                $id = (int)$spot['id'];
                $spot['id']               = $id;
                $spot['latitude']         = (float)$spot['latitude'];
                $spot['longitude']        = (float)$spot['longitude'];
                $spot['checkin_radius_m'] = (int)$spot['checkin_radius_m'];
                $spot['badge_image_path'] = resolveBadgeImagePath($id, $spot['badge_image_url'] ?? null);
                unset($spot['badge_image_url']);
                $spot['quizzes']          = $quizzesBySpot[$id] ?? [];
            }
            unset($spot);

            echo json_encode([
                'status' => 'success',
                'data'   => $spots,
            ], JSON_UNESCAPED_UNICODE);
            break;

        // -----------------------------------------------------------------
        // 2. 特定のスポット1件の詳細＋クイズを取得
        // GET /api/app_get_data.php?type=spot&spot_id=1
        // -----------------------------------------------------------------
        case 'spot':
            if ($spotId <= 0) {
                http_response_code(400);
                echo json_encode([
                    'status'  => 'error',
                    'message' => '有効な spot_id を指定してください',
                ], JSON_UNESCAPED_UNICODE);
                exit;
            }

            $stmt = $pdo->prepare("
                SELECT
                    id,
                    name,
                    description,
                    category,
                    latitude,
                    longitude,
                    checkin_radius_m,
                    badge_name,
                    badge_image_url
                FROM spots
                WHERE id = :spot_id
            ");
            $stmt->execute([':spot_id' => $spotId]);
            $spot = $stmt->fetch();

            if (!$spot) {
                http_response_code(404);
                echo json_encode([
                    'status'  => 'error',
                    'message' => '指定されたスポットが見つかりません',
                ], JSON_UNESCAPED_UNICODE);
                exit;
            }

            $quizStmt = $pdo->prepare("
                SELECT
                    id,
                    spot_id,
                    question_order,
                    question_text,
                    choice_1,
                    choice_2,
                    choice_3,
                    choice_4,
                    correct_choice,
                    explanation
                FROM quizzes
                WHERE spot_id = :spot_id
                ORDER BY question_order ASC
            ");
            $quizStmt->execute([':spot_id' => $spotId]);
            $quizzes = $quizStmt->fetchAll();

            foreach ($quizzes as &$q) {
                $q['id']             = (int)$q['id'];
                $q['spot_id']        = (int)$q['spot_id'];
                $q['question_order'] = (int)$q['question_order'];
                $q['correct_choice'] = (int)$q['correct_choice'];
            }
            unset($q);

            $id = (int)$spot['id'];
            $spot['id']               = $id;
            $spot['latitude']         = (float)$spot['latitude'];
            $spot['longitude']        = (float)$spot['longitude'];
            $spot['checkin_radius_m'] = (int)$spot['checkin_radius_m'];
            $spot['badge_image_path'] = resolveBadgeImagePath($id, $spot['badge_image_url'] ?? null);
            unset($spot['badge_image_url']);
            $spot['quizzes']          = $quizzes;

            echo json_encode([
                'status' => 'success',
                'data'   => $spot,
            ], JSON_UNESCAPED_UNICODE);
            break;

        // -----------------------------------------------------------------
        // 3. ユーザーの進捗（獲得バッジ一覧・達成率・クイズスコア）を取得
        // GET /api/app_get_data.php?type=user_progress&user_id=1
        // -----------------------------------------------------------------
        case 'user_progress':
            if ($userId <= 0) {
                http_response_code(400);
                echo json_encode([
                    'status'  => 'error',
                    'message' => '有効な user_id を指定してください',
                ], JSON_UNESCAPED_UNICODE);
                exit;
            }

            $earnedBadges = [];
            if (tableExists($pdo, 'user_badges')) {
                $badgeStmt = $pdo->prepare("
                    SELECT
                        ub.*,
                        s.name AS spot_name,
                        s.badge_image_url
                    FROM user_badges ub
                    LEFT JOIN spots s ON ub.spot_id = s.id
                    WHERE ub.user_id = :user_id
                    ORDER BY ub.spot_id ASC
                ");
                $badgeStmt->execute([':user_id' => $userId]);
                $rawBadges = $badgeStmt->fetchAll();

                foreach ($rawBadges as $row) {
                    $sId = (int)$row['spot_id'];
                    $earnedBadges[] = [
                        'spot_id'     => $sId,
                        'spot_name'   => $row['spot_name'] ?? '',
                        'image_path'  => resolveBadgeImagePath($sId, $row['badge_image_url'] ?? ($row['image_path'] ?? null)),
                        'acquired_at' => $row['acquired_at'] ?? ($row['earned_at'] ?? null),
                    ];
                }
            }

            $earnedCount    = count($earnedBadges);
            $totalBadges    = 39;
            $completionRate = round(($earnedCount / $totalBadges) * 100, 1);
            $isAllCompleted = $earnedCount >= $totalBadges ? 1 : 0;

            $summary = [
                'earned_count'     => $earnedCount,
                'total_badges'     => $totalBadges,
                'completion_rate'  => $completionRate,
                'is_all_completed' => $isAllCompleted,
            ];

            $quizScores = [];
            if (tableExists($pdo, 'user_quiz_scores')) {
                $scoreStmt = $pdo->prepare("
                    SELECT
                        spot_id,
                        correct_count,
                        best_correct_count,
                        total_questions,
                        is_cleared,
                        attempt_count,
                        updated_at
                    FROM user_quiz_scores
                    WHERE user_id = :user_id
                    ORDER BY spot_id ASC
                ");
                $scoreStmt->execute([':user_id' => $userId]);
                $quizScores = $scoreStmt->fetchAll();

                foreach ($quizScores as &$score) {
                    $score['spot_id']            = (int)$score['spot_id'];
                    $score['correct_count']      = (int)$score['correct_count'];
                    $score['best_correct_count'] = (int)$score['best_correct_count'];
                    $score['total_questions']    = (int)$score['total_questions'];
                    $score['is_cleared']         = (int)$score['is_cleared'];
                    $score['attempt_count']      = (int)$score['attempt_count'];
                }
                unset($score);
            }

            echo json_encode([
                'status' => 'success',
                'data'   => [
                    'user_id'       => $userId,
                    'summary'       => $summary,
                    'earned_badges' => $earnedBadges,
                    'quiz_scores'   => $quizScores,
                ],
            ], JSON_UNESCAPED_UNICODE);
            break;

        // -----------------------------------------------------------------
        // 4. エリア別進捗一覧を取得（areasテーブル未作成時はspotsのcategoryから自動集計）
        // GET /api/app_get_data.php?type=areas&user_id=1
        // -----------------------------------------------------------------
        case 'areas':
            if (tableExists($pdo, 'areas')) {
                $stmt = $pdo->query("SELECT id, name, completed, total FROM areas ORDER BY id ASC");
                $areas = $stmt->fetchAll();

                foreach ($areas as &$area) {
                    $area['id']        = (int)$area['id'];
                    $area['completed'] = (int)$area['completed'];
                    $area['total']     = (int)$area['total'];
                }
                unset($area);
            } else {
                // areasテーブルが無い場合は spots.category ごとの総数と達成数を動的に集計
                $sql = "
                    SELECT
                        s.category AS name,
                        COUNT(DISTINCT ub.spot_id) AS completed,
                        COUNT(DISTINCT s.id) AS total
                    FROM spots s
                    LEFT JOIN user_badges ub
                        ON s.id = ub.spot_id AND ub.user_id = :user_id
                    GROUP BY s.category
                    ORDER BY MIN(s.id) ASC
                ";
                $stmt = $pdo->prepare($sql);
                $stmt->execute([':user_id' => $userId]);
                $rows = $stmt->fetchAll();

                $areas = [];
                foreach ($rows as $idx => $row) {
                    $areas[] = [
                        'id'        => $idx + 1,
                        'name'      => $row['name'],
                        'completed' => (int)$row['completed'],
                        'total'     => (int)$row['total'],
                    ];
                }
            }

            echo json_encode([
                'status' => 'success',
                'data'   => $areas,
            ], JSON_UNESCAPED_UNICODE);
            break;

        default:
            http_response_code(400);
            echo json_encode([
                'status'  => 'error',
                'message' => '不正な type パラメータです（spots / spot / user_progress / areas）',
            ], JSON_UNESCAPED_UNICODE);
            break;
    }
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'データベースエラーが発生しました',
        'detail'  => $e->getMessage(),
    ], JSON_UNESCAPED_UNICODE);
}
