<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();
    $userId = null;

    $email = $_SESSION['user']['email'] ?? $_SESSION['email'] ?? null;
    if (!empty($email)) {
        $uStmt = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $uStmt->execute([':email' => trim((string)$email)]);
        $uRow = $uStmt->fetch();
        if ($uRow) {
            $userId = (int)$uRow['id'];
            $_SESSION['user_id'] = $userId;
        }
    }

    if ($userId === null) {
        $rawId = $_SESSION['user_id'] ?? $_SESSION['user']['id'] ?? null;
        if ($rawId !== null && ctype_digit((string)$rawId) && (int)$rawId > 0) {
            $userId = (int)$rawId;
        }
    }

    $totalSpots = (int)$pdo->query('SELECT COUNT(*) FROM spots')->fetchColumn();

    if ($userId === null) {
        echo json_encode([
            'status'          => 'ok',
            'logged_in'       => false,
            'collected_count' => 0,
            'total_spots'     => $totalSpots,
            'total_score'     => 0,
            'badges'          => [],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // 獲得済みバッジ一覧（spotsと結合して名称・画像も返す）
    $bStmt = $pdo->prepare(
        "SELECT ub.spot_id,
                s.name AS spot_name,
                s.badge_name,
                s.badge_image_url,
                DATE_FORMAT(ub.acquired_at, '%Y.%m.%d') AS earned_date
         FROM user_badges ub
         INNER JOIN spots s ON s.id = ub.spot_id
         WHERE ub.user_id = :user_id
         ORDER BY ub.spot_id ASC"
    );
    $bStmt->execute([':user_id' => $userId]);
    $badges = $bStmt->fetchAll();

    // 累計スコア（quiz_logsから集計）
    $sStmt = $pdo->prepare('SELECT COALESCE(SUM(score_earned), 0) FROM quiz_logs WHERE user_id = :user_id');
    $sStmt->execute([':user_id' => $userId]);
    $totalScore = (int)$sStmt->fetchColumn();

    echo json_encode([
        'status'          => 'ok',
        'logged_in'       => true,
        'user_id'         => $userId,
        'collected_count' => count($badges),
        'total_spots'     => $totalSpots,
        'total_score'     => $totalScore,
        'badges'          => $badges,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('mypage_progress error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}