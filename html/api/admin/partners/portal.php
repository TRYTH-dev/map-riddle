<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function tieupError(int $code, string $message): void
{
    global $pdo;
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    require_once __DIR__ . '/../../config/db.php';
    require_once __DIR__ . '/../../lib/admin_guard.php';
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    $pdo = getDbConnection();
    requireSpotAdminUser($pdo);
    require_once __DIR__ . '/../../lib/partner_portal.php';
    $query = static function (string $sql, array $params = []) use ($pdo): PDOStatement {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    };

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $partners = [];
        foreach ($query('SELECT id, name, access_token_hash IS NOT NULL AS has_token,
            access_token_issued_at FROM partners ORDER BY id') as $row) {
            $row['has_token'] = (bool)$row['has_token'];
            $row['credentials'] = [];
            $partners[$row['id']] = $row;
        }
        foreach ($query('SELECT id, partner_id, login_id, is_active, last_login_at, created_at
            FROM partner_credentials ORDER BY id') as $row) {
            $partnerId = $row['partner_id'];
            unset($row['partner_id']);
            if (isset($partners[$partnerId])) {
                $partners[$partnerId]['credentials'][] = $row;
            }
        }
        echo json_encode(['status' => 'ok', 'partners' => array_values($partners)], JSON_UNESCAPED_UNICODE);
        exit;
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        tieupError(405, 'method not allowed');
    }
    if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
        tieupError(415, 'JSON形式で送信してください。');
    }
    $data = json_decode(file_get_contents('php://input'));
    $action = $data->action ?? '';
    $result = ['status' => 'ok'];
    $pdo->beginTransaction();
    if ($action === 'issue_token' || $action === 'issue_credential') {
        $id = $data->partner_id ?? null;
        if (!is_int($id) || !$query('SELECT id FROM partners WHERE id = ? FOR UPDATE', [$id])->fetchColumn()) {
            tieupError(404, 'パートナーが見つかりません。');
        }
        if ($action === 'issue_token') {
            $token = partnerPortalGenerateToken();
            $query('UPDATE partners SET access_token_hash = ?, access_token_issued_at = NOW()
                WHERE id = ?', [hash('sha256', $token), $id]);
            $result += ['token' => $token, 'url' => '/partner.php?t=' . $token];
        } else {
            $loginId = is_string($data->login_id ?? null) ? trim($data->login_id) : '';
            if (!preg_match('/^.{1,191}$/usD', $loginId)) {
                tieupError(400, 'ログインIDを191文字以内で入力してください。');
            }
            $password = partnerPortalGeneratePassword();
            $query('INSERT INTO partner_credentials (partner_id, login_id, password_hash)
                VALUES (?, ?, ?)', [$id, $loginId, password_hash($password, PASSWORD_DEFAULT)]);
            $result += ['login_id' => $loginId, 'password' => $password];
        }
    } elseif ($action === 'reset_password' || $action === 'set_credential_active') {
        $id = $data->credential_id ?? null;
        if (!is_int($id) || !$query('SELECT id FROM partner_credentials WHERE id = ? FOR UPDATE', [$id])->fetchColumn()) {
            tieupError(404, 'ログインIDが見つかりません。');
        }
        if ($action === 'reset_password') {
            $password = partnerPortalGeneratePassword();
            $query('UPDATE partner_credentials SET password_hash = ? WHERE id = ?',
                [password_hash($password, PASSWORD_DEFAULT), $id]);
            $result['password'] = $password;
        } else {
            if (!in_array($data->is_active ?? null, [0, 1, true, false], true)) {
                tieupError(400, '有効状態を指定してください。');
            }
            $query('UPDATE partner_credentials SET is_active = ? WHERE id = ?', [(int)$data->is_active, $id]);
        }
    } else {
        tieupError(400, '操作が正しくありません。');
    }
    $pdo->commit();
    echo json_encode($result, JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if ($e instanceof PDOException && ($e->errorInfo[1] ?? null) === 1062) {
        tieupError(409, 'このログインIDはすでに使用されています。');
    }
    tieupError(500, '処理に失敗しました。');
}
