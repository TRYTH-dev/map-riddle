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
// DB接続設定
// 既存の html/api/config/ 内にDB接続ファイルがある場合は、
// 下記の require_once のパスを合わせて不要なPDO生成部分を削除してください。
// =========================================================================
$configCandidates = [
    __DIR__ . '/config/db.php',
    __DIR__ . '/config/database.php',
    __DIR__ . '/config/config.php',
];

$configLoaded = false;
foreach ($configCandidates as $candidate) {
    if (file_exists($candidate)) {
        require_once $candidate;
        $configLoaded = true;
        break;
    }
}

/**
 * 既存configから $pdo または getDbConnection() を取得、なければ環境変数/デフォルト値で接続
 */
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

    $host = defined('DB_HOST') ? DB_HOST : (getenv('DB_HOST') ?: 'localhost');
    $name = defined('DB_NAME') ? DB_NAME : (getenv('DB_NAME') ?: 'map_riddle');
    $user = defined('DB_USER') ? DB_USER : (getenv('DB_USER') ?: 'root');
    $pass = defined('DB_PASS') ? DB_PASS : (getenv('DB_PASS') ?: '');

    $dsn = "mysql:host={$host};dbname={$name};charset=utf8mb4";
    return new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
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
                    s.id,
                    s.name,
                    s.description,
                    s.category,
                    s.latitude,
                    s.longitude,
                    s.checkin_radius_m,
                    s.badge_name,
                    COALESCE(NULLIF(s.badge_image_url, ''), b.image_path, '') AS badge_image_path
                FROM spots s
                LEFT JOIN badge b ON s.id = b.id
                ORDER BY s.id ASC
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
                $spot['id']               = (int)$spot['id'];
                $spot['latitude']         = (float)$spot['latitude'];
                $spot['longitude']        = (float)$spot['longitude'];
                $spot['checkin_radius_m'] = (int)$spot['checkin_radius_m'];
                $spot['quizzes']          = $quizzesBySpot[$spot['id']] ?? [];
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
                    s.id,
                    s.name,
                    s.description,
                    s.category,
                    s.latitude,
                    s.longitude,
                    s.checkin_radius_m,
                    s.badge_name,
                    COALESCE(NULLIF(s.badge_image_url, ''), b.image_path, '') AS badge_image_path
                FROM spots s
                LEFT JOIN badge b ON s.id = b.id
                WHERE s.id = :spot_id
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

            $spot['id']               = (int)$spot['id'];
            $spot['latitude']         = (float)$spot['latitude'];
            $spot['longitude']        = (float)$spot['longitude'];
            $spot['checkin_radius_m'] = (int)$spot['checkin_radius_m'];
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

            // 獲得済みバッジ一覧（init.sql の acquired_at / user_badge_progress.sql の earned_at 両対応）
            $badgeStmt = $pdo->prepare("
                SELECT
                    ub.spot_id,
                    COALESCE(b.spot_name, s.name, '') AS spot_name,
                    COALESCE(b.image_path, s.badge_image_url, '') AS image_path,
                    ub.*
                FROM user_badges ub
                LEFT JOIN badge b ON ub.spot_id = b.id
                LEFT JOIN spots s ON ub.spot_id = s.id
                WHERE ub.user_id = :user_id
                ORDER BY ub.spot_id ASC
            ");
            $badgeStmt->execute([':user_id' => $userId]);
            $rawBadges = $badgeStmt->fetchAll();

            $earnedBadges = [];
            foreach ($rawBadges as $row) {
                $earnedBadges[] = [
                    'spot_id'     => (int)$row['spot_id'],
                    'spot_name'   => $row['spot_name'],
                    'image_path'  => $row['image_path'],
                    'acquired_at' => $row['acquired_at'] ?? ($row['earned_at'] ?? null),
                ];
            }

            $earnedCount     = count($earnedBadges);
            $totalBadges     = 39;
            $completionRate  = round(($earnedCount / $totalBadges) * 100, 1);
            $isAllCompleted  = $earnedCount >= $totalBadges ? 1 : 0;

            $summary = [
                'earned_count'     => $earnedCount,
                'total_badges'     => $totalBadges,
                'completion_rate'  => $completionRate,
                'is_all_completed' => $isAllCompleted,
            ];

            // クイズスコア一覧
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
        // 4. エリア別進捗一覧を取得
        // GET /api/app_get_data.php?type=areas
        // -----------------------------------------------------------------
        case 'areas':
            $stmt = $pdo->query("SELECT id, name, completed, total FROM areas ORDER BY id ASC");
            $areas = $stmt->fetchAll();

            foreach ($areas as &$area) {
                $area['id']        = (int)$area['id'];
                $area['completed'] = (int)$area['completed'];
                $area['total']     = (int)$area['total'];
            }
            unset($area);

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
