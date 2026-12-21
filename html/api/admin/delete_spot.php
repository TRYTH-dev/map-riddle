<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

require_once dirname(__DIR__) . '/config/db.php';
require_once dirname(__DIR__) . '/lib/admin_guard.php';

/**
 * JSON レスポンスを出力して終了する。
 *
 * @param array<string, mixed> $payload
 */
function deleteSpotRespondJson(array $payload, int $status): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? '')) !== 'POST') {
    spotAdminNotFound();
}

$pdo = getDbConnection();
$adminUser = requireSpotAdminUser($pdo);

$inputData = $_POST;
if ($inputData === []) {
    $rawBody = file_get_contents('php://input');
    if (is_string($rawBody) && trim($rawBody) !== '') {
        $decoded = json_decode($rawBody, true);
        if (is_array($decoded)) {
            $inputData = $decoded;
        }
    }
}

$rawSpotId = $inputData['spot_id'] ?? null;
if (is_int($rawSpotId)) {
    $spotId = $rawSpotId;
} elseif (is_string($rawSpotId)) {
    $trimmedSpotId = trim($rawSpotId);
    if ($trimmedSpotId === '' || !ctype_digit($trimmedSpotId)) {
        spotAdminNotFound();
    }
    $spotId = (int)$trimmedSpotId;
} else {
    spotAdminNotFound();
}

if ($spotId <= 0 || $spotId >= 2147483647) {
    spotAdminNotFound();
}

$stmtSpot = $pdo->prepare('SELECT id, name, badge_image_url, latitude, longitude FROM spots WHERE id = :id LIMIT 1');
$stmtSpot->execute([':id' => $spotId]);
$spotRow = $stmtSpot->fetch();
if (!$spotRow) {
    spotAdminNotFound();
}

$confirmName = isset($inputData['confirm_name']) && is_string($inputData['confirm_name'])
    ? trim($inputData['confirm_name'])
    : '';
$targetName = (string)($spotRow['name'] ?? '');

if ($confirmName === '' || $confirmName !== $targetName) {
    deleteSpotRespondJson([
        'status'  => 'error',
        'message' => '確認のため、スポット名称を正確に入力してください。',
    ], 400);
}

$quizCount = 0;
$badgeUserCount = 0;
$quizLogCount = 0;

try {
    $pdo->beginTransaction();

    $stmtQuizCount = $pdo->prepare('SELECT COUNT(*) FROM quizzes WHERE spot_id = :spot_id');
    $stmtQuizCount->execute([':spot_id' => $spotId]);
    $quizCount = (int)$stmtQuizCount->fetchColumn();

    $stmtBadgeUserCount = $pdo->prepare('SELECT COUNT(*) FROM user_badges WHERE spot_id = :spot_id');
    $stmtBadgeUserCount->execute([':spot_id' => $spotId]);
    $badgeUserCount = (int)$stmtBadgeUserCount->fetchColumn();

    $stmtQuizLogCount = $pdo->prepare('
        SELECT COUNT(*)
        FROM quiz_logs ql
        INNER JOIN quizzes q ON q.id = ql.quiz_id
        WHERE q.spot_id = :spot_id
    ');
    $stmtQuizLogCount->execute([':spot_id' => $spotId]);
    $quizLogCount = (int)$stmtQuizLogCount->fetchColumn();

    // badge テーブルには外部キーが無いため明示的に削除する
    $stmtDeleteBadge = $pdo->prepare('DELETE FROM badge WHERE id = :id');
    $stmtDeleteBadge->execute([':id' => $spotId]);

    // quizzes / user_badges / quiz_logs は FK ON DELETE CASCADE で整合的に削除される
    $stmtDeleteSpot = $pdo->prepare('DELETE FROM spots WHERE id = :id');
    $stmtDeleteSpot->execute([':id' => $spotId]);

    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('delete_spot.php error: ' . $e->getMessage());
    deleteSpotRespondJson([
        'status'  => 'error',
        'message' => 'スポットの削除に失敗しました。時間をおいて再度お試しください。',
    ], 500);
}

// コミット後にバッジ画像ファイルを削除（パストラバーサル防止）
$badgeUrl = trim((string)($spotRow['badge_image_url'] ?? ''));
if ($badgeUrl !== '') {
    $baseName = basename($badgeUrl);
    if (preg_match('/^spot_[0-9]+\.png$/', $baseName) === 1) {
        $badgeDir = realpath(dirname(__DIR__, 2) . '/assets/badges');
        if ($badgeDir !== false) {
            $targetPath = $badgeDir . DIRECTORY_SEPARATOR . $baseName;
            if (is_file($targetPath) && realpath(dirname($targetPath)) === $badgeDir) {
                if (!@unlink($targetPath)) {
                    error_log(sprintf(
                        'delete_spot.php warning: failed to unlink badge image spot_id=%d path=%s',
                        $spotId,
                        $targetPath
                    ));
                }
            }
        }
    }
}

// ステージング環境でのみ、コミット後にスポット削除を監査ログに記録する
if (debugIsStagingHost()) {
    debugAudit($pdo, (int)$adminUser['id'], 'spot_delete', 'spot:' . $spotId, [
        'name'          => $targetName,
        'latitude'      => (float)$spotRow['latitude'],
        'longitude'     => (float)$spotRow['longitude'],
        'linked_counts' => [
            'quizzes'     => $quizCount,
            'user_badges' => $badgeUserCount,
            'quiz_logs'   => $quizLogCount,
        ],
    ]);
}

error_log(sprintf(
    'delete_spot.php success: admin=%s spot_id=%d name=%s quizzes=%d badge_users=%d quiz_logs=%d',
    $adminUser['email'],
    $spotId,
    $targetName,
    $quizCount,
    $badgeUserCount,
    $quizLogCount
));

deleteSpotRespondJson([
    'status'  => 'ok',
    'spot_id' => $spotId,
    'deleted' => [
        'quizzes'     => $quizCount,
        'badge_users' => $badgeUserCount,
        'quiz_logs'   => $quizLogCount,
    ],
], 200);
