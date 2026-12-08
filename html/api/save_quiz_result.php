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

// 3. DB接続（正規設定）
require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();

    $pdo->beginTransaction();

    // quiz_id 補完用ステートメント（spot_id と question_order から検索）
    $stmtFindQuiz = $pdo->prepare("
        SELECT id
        FROM quizzes
        WHERE spot_id = :spot_id AND question_order = :question_order
        LIMIT 1
    ");

    // 4. 解答履歴を quiz_logs に登録
    $stmtLog = $pdo->prepare("
        INSERT INTO quiz_logs
            (user_id, quiz_id, selected_choice, is_correct)
        VALUES
            (:user_id, :quiz_id, :selected_choice, :is_correct)
    ");

    $savedCount = 0;
    foreach ($answers as $ans) {
        $quizId = isset($ans['quiz_id']) && (int)$ans['quiz_id'] > 0 ? (int)$ans['quiz_id'] : null;
        $questionOrder = (int)($ans['question_order'] ?? 0);

        // quiz_id が未送信または null の場合は spot_id と question_order で DB から補完
        if ($quizId === null && $questionOrder > 0) {
            $stmtFindQuiz->execute([
                ':spot_id' => $spotId,
                ':question_order' => $questionOrder,
            ]);
            $foundQuiz = $stmtFindQuiz->fetch();
            if ($foundQuiz && isset($foundQuiz['id'])) {
                $quizId = (int)$foundQuiz['id'];
            }
        }

        // 検索しても見つからない解答は保存対象から除外し、ログに記録する
        if ($quizId === null) {
            error_log(sprintf(
                'save_quiz_result: quiz_id not found (spot_id=%d, question_order=%d)',
                $spotId,
                $questionOrder
            ));
            continue;
        }

        $stmtLog->execute([
            ':user_id'         => $userId,
            ':quiz_id'         => $quizId,
            ':selected_choice' => (int)($ans['selected_choice'] ?? 0),
            ':is_correct'      => !empty($ans['is_correct']) ? 1 : 0,
        ]);
        $savedCount++;
    }

    // 5. 全問正解（クリア）なら user_badges にバッジを登録（重複時はスキップ）
    if ($isCleared) {
        $stmtBadge = $pdo->prepare("
            INSERT IGNORE INTO user_badges (user_id, spot_id)
            VALUES (:user_id, :spot_id)
        ");
        $stmtBadge->execute([
            ':user_id' => $userId,
            ':spot_id' => $spotId,
        ]);
    }

    $pdo->commit();

    echo json_encode([
        'status' => 'success',
        'user_id' => $userId,
        'saved_count' => $savedCount,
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