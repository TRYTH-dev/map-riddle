<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/bootstrap.php';
startApiSession();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();
    $userId = null;
    $row = null;

    $email = $_SESSION['user']['email'] ?? $_SESSION['email'] ?? null;
    if (!empty($email)) {
        $stmt = $pdo->prepare('SELECT id, name, nickname, email, language, google_sub FROM users WHERE email = :email LIMIT 1');
        $stmt->execute([':email' => trim((string)$email)]);
        $row = $stmt->fetch();
        if ($row) {
            $userId = (int)$row['id'];
            $_SESSION['user_id'] = $userId;
        }
    }

    if ($userId === null) {
        $rawId = $_SESSION['user_id'] ?? $_SESSION['user']['id'] ?? null;
        if ($rawId !== null && ctype_digit((string)$rawId) && (int)$rawId > 0) {
            $stmt = $pdo->prepare('SELECT id, name, nickname, email, language, google_sub FROM users WHERE id = :id LIMIT 1');
            $stmt->execute([':id' => (int)$rawId]);
            $row = $stmt->fetch();
            if ($row) {
                $userId = (int)$row['id'];
            }
        }
    }

    if ($userId === null || !$row) {
        echo json_encode([
            'status'    => 'ok',
            'isLinked'  => false,
            'logged_in' => false,
            'user'      => null,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmt = $pdo->prepare('SELECT DISTINCT provider FROM auth_identities WHERE user_id = :id ORDER BY provider');
    $stmt->execute([':id' => $userId]);
    $providers = $stmt->fetchAll(PDO::FETCH_COLUMN);
    if (!$providers && ($row['google_sub'] ?? '') !== '') {
        $providers[] = 'google';
    }

    echo json_encode([
        'status'    => 'ok',
        'isLinked'  => true,
        'logged_in' => true,
        'user_id'   => $userId,
        'user'      => [
            'id'       => $userId,
            'name'     => $row['name'],
            'email'    => $row['email'],
            'language' => $row['language'],
            'nickname' => $row['nickname'],
            'providers' => $providers,
            'picture'  => $_SESSION['user']['picture'] ?? '',
        ],
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('retarn.php error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'    => 'error',
        'isLinked'  => false,
        'logged_in' => false,
        'user'      => null,
    ], JSON_UNESCAPED_UNICODE);
}