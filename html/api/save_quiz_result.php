<?php
session_start();
header('Content-Type: application/json; charset=utf-8');

// 1. セッションからユーザーIDを取得（getSessionUserId() と同じ優先順・正の整数のみ採用）
$userId = 0;
foreach ([
    $_SESSION['user']['id'] ?? null,
    $_SESSION['user_id'] ?? null,
    $_SESSION['id'] ?? null,
] as $candidateUserId) {
    if ($candidateUserId !== null && $candidateUserId !== '' && is_numeric($candidateUserId) && (int)$candidateUserId > 0) {
        $userId = (int)$candidateUserId;
        break;
    }
}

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
$answers = $data['answers'];

// 3. DB接続（正規設定）
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/geo.php';

try {
    $pdo = getDbConnection();

    // 3-2. サーバー側GPS位置検証（管理者メールアドレス tryth.dev@gmail.com の場合はスキップ）
    $sessionEmail = strtolower(trim((string)($_SESSION['user']['email'] ?? '')));
    if ($sessionEmail !== 'tryth.dev@gmail.com') {
        if (!isset($data['lat'], $data['lng']) || !is_numeric($data['lat']) || !is_numeric($data['lng'])) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'location required']);
            exit;
        }
        $userLat = (float)$data['lat'];
        $userLng = (float)$data['lng'];
        if (
            !is_finite($userLat) || !is_finite($userLng) ||
            $userLat < -90.0 || $userLat > 90.0 ||
            $userLng < -180.0 || $userLng > 180.0
        ) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'location required']);
            exit;
        }

        $stmtSpot = $pdo->prepare("
            SELECT latitude, longitude
            FROM spots
            WHERE id = :spot_id
            LIMIT 1
        ");
        $stmtSpot->execute([':spot_id' => $spotId]);
        $spotRow = $stmtSpot->fetch();
        if (!$spotRow) {
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'spot not found']);
            exit;
        }

        $distanceMeters = calculateDistanceMeters(
            $userLat,
            $userLng,
            (float)$spotRow['latitude'],
            (float)$spotRow['longitude']
        );
        if ($distanceMeters > 50.0) {
            http_response_code(403);
            echo json_encode(['status' => 'error', 'message' => 'out of range']);
            exit;
        }
    }

    $pdo->beginTransaction();

    // quiz_id から正解番号を取得するステートメント（spot_id 一致も確認）
    $stmtGetQuiz = $pdo->prepare("
        SELECT id, correct_choice
        FROM quizzes
        WHERE id = :quiz_id AND spot_id = :spot_id
        LIMIT 1
    ");

    // quiz_id 補完用ステートメント（spot_id と question_order から検索）
    $stmtFindQuiz = $pdo->prepare("
        SELECT id, correct_choice
        FROM quizzes
        WHERE spot_id = :spot_id AND question_order = :question_order
        LIMIT 1
    ");

    // スポットのクイズ総数を取得
    $stmtTotal = $pdo->prepare("
        SELECT COUNT(*) AS total
        FROM quizzes
        WHERE spot_id = :spot_id
    ");
    $stmtTotal->execute([':spot_id' => $spotId]);
    $totalSpotQuizzes = (int)($stmtTotal->fetch()['total'] ?? 0);

    // 4. 解答履歴を quiz_logs に登録（正誤はサーバー側で再計算）
    $stmtLog = $pdo->prepare("
        INSERT INTO quiz_logs
            (user_id, quiz_id, selected_choice, is_correct)
        VALUES
            (:user_id, :quiz_id, :selected_choice, :is_correct)
    ");

    $savedCount = 0;
    $allCorrect = true;
    $correctQuizIds = [];

    foreach ($answers as $ans) {
        $quizId = isset($ans['quiz_id']) && (int)$ans['quiz_id'] > 0 ? (int)$ans['quiz_id'] : null;
        $questionOrder = (int)($ans['question_order'] ?? 0);
        $quizRow = null;

        if ($quizId !== null) {
            $stmtGetQuiz->execute([
                ':quiz_id' => $quizId,
                ':spot_id' => $spotId,
            ]);
            $quizRow = $stmtGetQuiz->fetch() ?: null;
        } elseif ($questionOrder > 0) {
            // quiz_id が未送信または null の場合は spot_id と question_order で DB から補完
            $stmtFindQuiz->execute([
                ':spot_id' => $spotId,
                ':question_order' => $questionOrder,
            ]);
            $quizRow = $stmtFindQuiz->fetch() ?: null;
        }

        // 検索しても見つからない解答は保存対象から除外し、ログに記録する
        if (!$quizRow || !isset($quizRow['id'], $quizRow['correct_choice'])) {
            error_log(sprintf(
                'save_quiz_result: quiz not found (spot_id=%d, quiz_id=%s, question_order=%d)',
                $spotId,
                $quizId !== null ? (string)$quizId : 'null',
                $questionOrder
            ));
            $allCorrect = false;
            continue;
        }

        $resolvedQuizId = (int)$quizRow['id'];
        $dbCorrectChoice = (int)$quizRow['correct_choice'];
        $selectedChoice = (int)($ans['selected_choice'] ?? 0);
        $isCorrect = ($selectedChoice === $dbCorrectChoice) ? 1 : 0;

        if ($isCorrect === 1) {
            $correctQuizIds[$resolvedQuizId] = true;
        } else {
            $allCorrect = false;
        }

        $stmtLog->execute([
            ':user_id'         => $userId,
            ':quiz_id'         => $resolvedQuizId,
            ':selected_choice' => $selectedChoice,
            ':is_correct'      => $isCorrect,
        ]);
        $savedCount++;
    }

    // サーバー側再計算：全解答が正解かつスポット内の全クイズに解答している場合のみクリア
    $isCleared = ($totalSpotQuizzes > 0 && $savedCount > 0 && $allCorrect && count($correctQuizIds) === $totalSpotQuizzes);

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