<?php
header('Content-Type: application/json; charset=utf-8');
ini_set('display_errors', '0');

function clip_text(string $value, int $limit): string {
    if (function_exists('mb_substr')) {
        return mb_substr($value, 0, $limit, 'UTF-8');
    }
    return substr($value, 0, $limit);
}

try {
    if (!class_exists('SQLite3')) {
        throw new RuntimeException('PHPにSQLite3拡張が有効になっていません');
    }

    // reviews.php と同じフォルダに reviews.db を作成
    $dbFile = __DIR__ . '/reviews.db';
    $db = new SQLite3($dbFile);
    $db->busyTimeout(5000);

    $db->exec('CREATE TABLE IF NOT EXISTS comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nickname TEXT NOT NULL,
        rating INTEGER NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL
    )');

    if ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
        $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
        if ($id <= 0) {
            $rawBody = file_get_contents('php://input');
            $data = json_decode($rawBody, true);
            if (is_array($data) && isset($data['id'])) {
                $id = (int)$data['id'];
            }
        }

        if ($id <= 0) {
            http_response_code(400);
            echo json_encode(['error' => '削除するIDが指定されていません'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $stmt = $db->prepare('DELETE FROM comments WHERE id = :id');
        $stmt->bindValue(':id', $id, SQLITE3_INTEGER);
        $result = $stmt->execute();

        if ($result === false) {
            throw new RuntimeException('データベースからの削除に失敗しました');
        }

        echo json_encode([
            'status' => 'ok',
            'deleted_id' => $id,
            'changes' => (int)$db->changes()
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $rawBody = file_get_contents('php://input');
        $data = json_decode($rawBody, true);
        if (!is_array($data)) {
            http_response_code(400);
            echo json_encode(['error' => '送信データの形式が正しくありません'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $nickname = trim((string)($data['author_name'] ?? ''));
        $rating = (int)($data['rating'] ?? 5);
        $title = trim((string)($data['title'] ?? ''));
        $body = trim((string)($data['comment'] ?? ''));

        if ($title === '' || $body === '' || $rating < 1 || $rating > 5) {
            http_response_code(400);
            echo json_encode(['error' => '評価・タイトル・感想を入力してください'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $stmt = $db->prepare(
            'INSERT INTO comments (nickname, rating, title, body, created_at)
             VALUES (:nickname, :rating, :title, :body, :created_at)'
        );
        $stmt->bindValue(':nickname', $nickname !== '' ? clip_text($nickname, 24) : 'ゲスト', SQLITE3_TEXT);
        $stmt->bindValue(':rating', $rating, SQLITE3_INTEGER);
        $stmt->bindValue(':title', clip_text($title, 40), SQLITE3_TEXT);
        $stmt->bindValue(':body', clip_text($body, 300), SQLITE3_TEXT);
        $stmt->bindValue(':created_at', date('n月j日'), SQLITE3_TEXT);
        $result = $stmt->execute();

        if ($result === false) {
            throw new RuntimeException('データベースへの保存に失敗しました');
        }

        echo json_encode([
            'status' => 'ok',
            'id' => (int)$db->lastInsertRowID()
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $res = $db->query(
        'SELECT id, nickname AS author_name, rating, title, body AS comment, created_at AS date_label
         FROM comments
         ORDER BY id DESC
         LIMIT 30'
    );
    if ($res === false) {
        throw new RuntimeException('レビュー一覧の取得に失敗しました');
    }

    $reviews = [];
    $counts = [5 => 0, 4 => 0, 3 => 0, 2 => 0, 1 => 0];
    $total = 0;
    $sum = 0;

    while ($row = $res->fetchArray(SQLITE3_ASSOC)) {
        $star = (int)$row['rating'];
        if ($star < 1) {
            $star = 1;
        }
        if ($star > 5) {
            $star = 5;
        }

        $reviews[] = [
            'id' => (int)$row['id'],
            'author_name' => (string)$row['author_name'],
            'rating' => $star,
            'title' => (string)$row['title'],
            'comment' => (string)$row['comment'],
            'date_label' => (string)$row['date_label'],
        ];

        $counts[$star]++;
        $total++;
        $sum += $star;
    }

    $average = $total > 0 ? round($sum / $total, 1) : 0.0;

    echo json_encode([
        'average' => $average,
        'total' => $total,
        'counts' => $counts,
        'reviews' => $reviews
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'error' => $e->getMessage()
    ], JSON_UNESCAPED_UNICODE);
}