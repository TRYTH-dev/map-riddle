<?php
declare(strict_types=1);
session_start();
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Method Not Allowed'], JSON_UNESCAPED_UNICODE);
    exit;
}

$rawInput = file_get_contents('php://input');
$payload = json_decode($rawInput, true);

if (!is_array($payload)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Invalid JSON'], JSON_UNESCAPED_UNICODE);
    exit;
}

$spotId    = isset($payload['spot_id']) ? (int)$payload['spot_id'] : 0;
$isCleared = !empty($payload['is_cleared']);
$answers   = is_array($payload['answers'] ?? null) ? $payload['answers'] : [];

if ($spotId <= 0) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'spot_id is required'], JSON_UNESCAPED_UNICODE);
    exit;
}

// DB接続
$host = getenv('DB_HOST') ?: 'db';
$db   = getenv('DB_NAME') ?: 'tryth_db';
$user = getenv('DB_USER') ?: 'root';
$pass = getenv('DB_PASSWORD') ?: 'rootpass';

try {
    $pdo = new PDO(
        "mysql:host={$host};dbname={$db};charset=utf8mb4",
        $user,
        $pass,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]
    );
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'DB接続エラー: ' . $e->getMessage()], JSON_UNESCAPED_UNICODE);
    exit;
}

// セッションからログインユーザーIDを特定
$userId = null;
if (!empty($_SESSION['user']['id'])) {
    $userId = (int)$_SESSION['user']['id'];
} elseif (!empty($_SESSION['user_id'])) {
    $userId = (int)$_SESSION['user_id'];
} elseif (!empty($_SESSION['user']['email'])) {
    $stmt = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$_SESSION['user']['email']]);
    $row = $stmt->fetch();
    if ($row) {
        $userId = (int)$row['id'];
    }
}

// 未ログイン（ゲスト）の場合はDB保存をスキップして正常終了を返す
if (!$userId) {
    echo json_encode([
        'status' => 'guest',
        'message' => '未ログインのためローカルのみに保存しました'
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $pdo->beginTransaction();

    // 1. quiz_logs に各問題の解答履歴を保存（マイページ連携用）
    if (!empty($answers)) {
        $findQuizStmt = $pdo->prepare('SELECT id FROM quizzes WHERE spot_id = ? AND question_order = ? LIMIT 1');
        $insertLogStmt = $pdo->prepare(
            'INSERT INTO quiz_logs (user_id, quiz_id, is_correct, score_earned, answered_at) VALUES (?, ?, ?, ?, NOW())'
        );

        $perQuestionScore = (int)floor(100 / count($answers));
        foreach ($answers as $ans) {
            $qOrder = (int)($ans['question_order'] ?? 0);
            $isCorrect = !empty($ans['is_correct']) ? 1 : 0;
            $earned = $isCorrect ? $perQuestionScore : 0;

            $findQuizStmt->execute([$spotId, $qOrder]);
            $quizRow = $findQuizStmt->fetch();
            if ($quizRow) {
                $insertLogStmt->execute([$userId, (int)$quizRow['id'], $isCorrect, $earned]);
            }
        }
    }

    // 2. 全問正解（バッジ獲得）時に DB へ保存
    $badgeSaved = false;
    if ($isCleared) {
        // user_badges テーブルが存在するか確認
        $tableCheck = $pdo->query("SHOW TABLES LIKE 'user_badges'")->fetch();
        if ($tableCheck) {
            // badges テーブルから該当 spot_id の badge_id を取得（なければ spot_id をそのまま利用）
            $badgeId = $spotId;
            $badgeTableCheck = $pdo->query("SHOW TABLES LIKE 'badges'")->fetch();
            if ($badgeTableCheck) {
                $bStmt = $pdo->prepare('SELECT id FROM badges WHERE spot_id = ? OR id = ? LIMIT 1');
                $bStmt->execute([$spotId, $spotId]);
                $bRow = $bStmt->fetch();
                if ($bRow) {
                    $badgeId = (int)$bRow['id'];
                }
            }

            // 重複獲得を防ぎつつ INSERT（IGNORE または事前チェック）
            $dupStmt = $pdo->prepare('SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ? LIMIT 1');
            $dupStmt->execute([$userId, $badgeId]);
            if (!$dupStmt->fetch()) {
                $insBadge = $pdo->prepare('INSERT INTO user_badges (user_id, badge_id, earned_at) VALUES (?, ?, NOW())');
                $insBadge->execute([$userId, $badgeId]);
            }
            $badgeSaved = true;
        }
    }

    $pdo->commit();

    echo json_encode([
        'status' => 'ok',
        'user_id' => $userId,
        'spot_id' => $spotId,
        'badge_saved' => $badgeSaved
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'message' => '保存エラー: ' . $e->getMessage()
    ], JSON_UNESCAPED_UNICODE);
}