<?php
declare(strict_types=1);
require_once dirname(__DIR__, 2) . '/lib/bootstrap.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Pragma: no-cache');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405); echo json_encode(['status'=>'error','message'=>'method not allowed']); exit;
}
$body = json_decode(file_get_contents('php://input') ?: '', true);
$attemptId = is_array($body) ? (string)($body['attempt_id'] ?? '') : '';
$attemptSecret = is_array($body) ? (string)($body['attempt_secret'] ?? '') : '';
if (!preg_match('/^[A-Za-z0-9_-]{16,64}$/', $attemptId) ||
    !preg_match('/^[A-Za-z0-9_-]{32,128}$/', $attemptSecret)) {
    http_response_code(400); echo json_encode(['status'=>'error','message'=>'invalid attempt']); exit;
}
require_once dirname(__DIR__, 2) . '/config/db.php';
require_once dirname(__DIR__, 2) . '/lib/app_session.php';
try {
    $pdo = getDbConnection();
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('SELECT token_hash, user_id, email, display_name, picture_url, language, attempt_secret_hash FROM app_login_codes WHERE attempt_id = :attempt_id AND expires_at > UTC_TIMESTAMP() LIMIT 1 FOR UPDATE');
    $stmt->execute([':attempt_id' => $attemptId]);
    $row = $stmt->fetch();
    if (!$row) {
        // まだGoogle認証が終わっていない（または深いリンク側で消費済み）。
        $pdo->rollBack();
        http_response_code(202);
        echo json_encode(['status'=>'pending']);
        exit;
    }
    if (!hash_equals((string)$row['attempt_secret_hash'], hash('sha256', $attemptSecret))) {
        $pdo->rollBack();
        http_response_code(401);
        echo json_encode(['status'=>'error','message'=>'invalid attempt secret']);
        exit;
    }
    $del = $pdo->prepare('DELETE FROM app_login_codes WHERE token_hash = :hash');
    $del->execute([':hash' => $row['token_hash']]);
    $pdo->commit();
    respondWithAppSession($row);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('App login poll exchange error: ' . $e->getMessage());
    http_response_code(500); echo json_encode(['status'=>'error','message'=>'login exchange failed']);
}
