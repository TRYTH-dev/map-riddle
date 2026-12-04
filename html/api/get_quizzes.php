<?php
header('Content-Type: application/json; charset=utf-8');

$spotId = isset($_GET['spot_id']) ? (int)$_GET['spot_id'] : 0;
if ($spotId <= 0) {
    http_response_code(400);
    echo json_encode(['error' => 'spot_id is required']);
    exit;
}

// Dockerの環境変数があれば優先し、なければ下の候補を順に試す
$host   = getenv('DB_HOST') ?: getenv('MYSQL_HOST') ?: 'db';
$dbname = getenv('DB_NAME') ?: getenv('MYSQL_DATABASE') ?: 'map_riddle';
$user   = getenv('DB_USER') ?: getenv('MYSQL_USER') ?: 'root';
$pass   = getenv('DB_PASS') ?: getenv('MYSQL_PASSWORD') ?: getenv('MYSQL_ROOT_PASSWORD');

// ▼▼▼【ここを変更・追加する】▼▼▼
// docker-compose.yml に書かれている [ユーザー名, パスワード, データベース名] を入れる
$candidates = $pass !== false
    ? [[$user, $pass, $dbname]]
    : [
        ['tryth_user', 'tryth_pass', 'tryth_db'], // ← ここを書き換える！
        ['root', 'root', 'map_riddle'],
        ['root', 'password', 'map_riddle'],
        ['root', '', 'map_riddle'],
    ];
// ▲▲▲【変更箇所はここまで】▲▲▲

$pdo = null;
$lastError = '';

foreach ($candidates as [$u, $p, $db]) {
    try {
        $pdo = new PDO(
            "mysql:host={$host};dbname={$db};charset=utf8mb4",
            $u,
            $p,
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
        );
        break;
    } catch (PDOException $e) {
        $lastError = $e->getMessage();
    }
}

if (!$pdo) {
    http_response_code(500);
    echo json_encode(['error' => 'DB接続失敗: ' . $lastError], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $stmt = $pdo->prepare("
        SELECT
            s.name AS spot_name,
            q.id,
            q.question_text,
            q.choice_1,
            q.choice_2,
            q.choice_3,
            q.choice_4,
            q.correct_choice,
            q.explanation
        FROM quizzes q
        JOIN spots s ON q.spot_id = s.id
        WHERE q.spot_id = :spot_id
        ORDER BY q.question_order ASC
    ");
    $stmt->execute([':spot_id' => $spotId]);
    $quizzes = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode($quizzes, JSON_UNESCAPED_UNICODE);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}