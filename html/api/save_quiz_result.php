<?php
session_start();
header('Content-Type: application/json; charset=utf-8');

// 1. セッションからユーザーIDを取得（よくあるセッション変数名に一通り対応）
$rawUserId = $_SESSION['user_id']
    ?? $_SESSION['id']
    ?? $_SESSION['user']['id']
    ?? null;

// 【パターンA】未ログイン（ゲスト）でも user_id = 0 としてDBに保存する場合（現在の設定）
$userId = $rawUserId !== null ? (int)$rawUserId : 0;

/* 
// 【パターンB】ログイン必須にする場合は上の1行を消し、以下のコメントを解除してください
if ($rawUserId === null) {
    http_response_code(401);
    echo json_encode([
        'status' => 'error',
        'message' => '未ログインのため保存しませんでした',
        'session_keys' => array_keys($_SESSION)
    ]);
    exit;
}
$userId = (int)$rawUserId;
*/

// 2. JSONデータの受け取りと検証
$data = json_decode(file_get_contents('php://input'), true);

if (!$data || !isset($data['spot_id'], $data['answers']) || !is_array($data['answers'])) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => '送信データが不正です']);
    exit;
}

$spotId = (int)$data['spot_id'];
$isCleared = !empty($data['is_cleared']);
$answers = $data['answers'];

// 3. DB接続設定（ご自身の環境に合わせて変更してください）
$dsn = 'mysql:host=localhost;dbname=kobe_app;charset=utf8mb4';
$dbUser = 'root';
$dbPass = '';

try {
    $pdo = new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

    $pdo->beginTransaction();

    // 4. 解答履歴・正解情報を quiz_logs に登録
    $stmtLog = $pdo->prepare("
        INSERT INTO quiz_logs 
            (user_id, spot_id, quiz_id, question_order, selected_choice, correct_choice, is_correct)
        VALUES 
            (:user_id, :spot_id, :quiz_id, :question_order, :selected_choice, :correct_choice, :is_correct)
    ");

    foreach ($answers as $ans) {
        $stmtLog->execute([
            ':user_id'         => $userId,
            ':spot_id'         => $spotId,
            ':quiz_id'         => isset($ans['quiz_id']) ? (int)$ans['quiz_id'] : null,
            ':question_order'  => (int)($ans['question_order'] ?? 0),
            ':selected_choice' => (int)($ans['selected_choice'] ?? 0),
            ':correct_choice'  => (int)($ans['correct_choice'] ?? 0),
            ':is_correct'      => !empty($ans['is_correct']) ? 1 : 0,
        ]);
    }

    // 5. 全問正解（クリア）なら user_badges にバッジを登録（重複時はスキップ）
    if ($isCleared) {
        $stmtBadge = $pdo->prepare("
            INSERT IGNORE INTO user_badges (user_id, badge_id)
            VALUES (:user_id, :badge_id)
        ");
        $stmtBadge->execute([
            ':user_id'  => $userId,
            ':badge_id' => $spotId,
        ]);
    }

    $pdo->commit();

    echo json_encode([
        'status' => 'success',
        'user_id' => $userId,
        'saved_count' => count($answers),
        'is_cleared' => $isCleared
    ]);

} catch (Exception $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'message' => 'DB保存エラー: ' . $e->getMessage()
    ]);
}