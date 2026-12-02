<?php
declare(strict_types=1);

ob_start();
header('Content-Type: application/json; charset=utf-8');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

try {
    // 配置場所に合わせてパスを確認してください
    // 例: html/api/auth/me.php なら dirname(__DIR__, 2) . '/config/db.php'
    // 例: html/api/me.php なら __DIR__ . '/config/db.php'
    $dbConfigPath = __DIR__ . '/config/db.php';
    if (!file_exists($dbConfigPath)) {
        throw new RuntimeException('db.php not found: ' . $dbConfigPath);
    }
    require_once $dbConfigPath;

    $sessionUser = $_SESSION['user'] ?? null;
    if (!is_array($sessionUser) || empty($sessionUser['id'])) {
        ob_clean();
        echo json_encode([
            'isLinked' => false,
            'user' => null,
        ]);
        exit;
    }

    $pdo = getDbConnection();
    $stmt = $pdo->prepare(
        'SELECT id, google_sub, name, email, language
         FROM users
         WHERE id = :id
         LIMIT 1'
    );
    $stmt->execute([':id' => $sessionUser['id']]);
    $dbUser = $stmt->fetch();

    ob_clean();
    if (!$dbUser) {
        echo json_encode([
            'isLinked' => false,
            'user' => null,
        ]);
        exit;
    }

    echo json_encode([
        'isLinked' => true,
        'user' => [
            'id' => $dbUser['id'],
            'google_sub' => $dbUser['google_sub'],
            'name' => $dbUser['name'],
            'email' => $dbUser['email'],
            'language' => $dbUser['language'],
            'picture' => $sessionUser['picture'] ?? '',
        ],
    ]);
} catch (Throwable $e) {
    ob_clean();
    http_response_code(500);
    echo json_encode([
        'isLinked' => false,
        'user' => null,
        'error' => $e->getMessage(),
    ]);
}