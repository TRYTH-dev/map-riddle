<?php
declare(strict_types=1);

require_once __DIR__ . '/debug_guard.php';

/**
 * 管理用スポット設定を読み込む（リクエスト内1回のみ）。
 *
 * @return array{allowed_emails: array<int, string>, badge_max_dimension: int, badge_max_bytes: int}
 */
function spotAdminConfig(): array
{
    static $config = null;
    if ($config !== null) {
        return $config;
    }

    $loaded = require dirname(__DIR__) . '/config/spot_admin.php';
    $config = is_array($loaded) ? $loaded : [
        'allowed_emails' => ['tryth.dev@gmail.com'],
        'badge_max_dimension' => 512,
        'badge_max_bytes' => 204800,
    ];

    return $config;
}

/**
 * 許可外アクセスに対して存在を匂わせない 404 JSON を返して終了する。
 * API 向けはこちらを使う。
 */
function spotAdminNotFound(): void
{
    http_response_code(404);
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode(['status' => 'error', 'message' => 'not found'], JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * 許可外アクセスに対してデザイン済み 404 ページ（html/404.html）を返して終了する。
 * 管理画面のようなブラウザ向けページ用。存在を匂わせない点は JSON 版と同じ。
 */
function spotAdminNotFoundPage(): void
{
    http_response_code(404);
    if (!headers_sent()) {
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-store');
    }
    $notFoundFile = dirname(__DIR__, 2) . '/404.html';
    if (is_file($notFoundFile)) {
        readfile($notFoundFile);
    } else {
        echo '404 Not Found';
    }
    exit;
}

/**
 * 管理権限を確認せず、セッションに対応するユーザー行を返す。
 * @return array{id: int, name: string, email: string}|null
 */
function findSpotAdminSessionUser(PDO $pdo): ?array
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }

    $rawEmail = $_SESSION['user']['email'] ?? $_SESSION['email'] ?? null;
    $email = is_string($rawEmail) ? trim($rawEmail) : '';

    if ($email === '') {
        $resolvedUserId = null;
        foreach ([
            $_SESSION['user']['id'] ?? null,
            $_SESSION['user_id'] ?? null,
            $_SESSION['id'] ?? null,
        ] as $candidateUserId) {
            if (
                $candidateUserId !== null &&
                $candidateUserId !== '' &&
                ctype_digit((string)$candidateUserId) &&
                (int)$candidateUserId > 0 &&
                (int)$candidateUserId < 2147483647
            ) {
                $resolvedUserId = (int)$candidateUserId;
                break;
            }
        }

        if ($resolvedUserId !== null) {
            $stmtById = $pdo->prepare('SELECT email FROM users WHERE id = :id LIMIT 1');
            $stmtById->execute([':id' => $resolvedUserId]);
            $rowById = $stmtById->fetch();
            if ($rowById && isset($rowById['email'])) {
                $email = trim((string)$rowById['email']);
            }
        }
    }

    if ($email === '') {
        return null;
    }

    // DB 上のメールアドレスを正として再検索
    $stmtUser = $pdo->prepare('SELECT id, name, email FROM users WHERE email = :email LIMIT 1');
    $stmtUser->execute([':email' => $email]);
    $userRow = $stmtUser->fetch();
    if (!$userRow || !isset($userRow['id'], $userRow['email'])) {
        return null;
    }

    $dbEmail = strtolower(trim((string)$userRow['email']));
    if ($dbEmail === '') {
        return null;
    }

    return [
        'id' => (int)$userRow['id'],
        'name' => (string)($userRow['name'] ?? ''),
        'email' => (string)$userRow['email'],
    ];
}

/** @return array{id: int, name: string, email: string}|null */
function findSpotAdminUser(PDO $pdo): ?array
{
    $userRow = findSpotAdminSessionUser($pdo);
    if ($userRow === null) {
        return null;
    }

    $dbEmail = strtolower(trim($userRow['email']));
    $config = spotAdminConfig();
    $allowedEmails = [];
    foreach ($config['allowed_emails'] ?? [] as $allowed) {
        if (is_string($allowed)) {
            $normalized = strtolower(trim($allowed));
            if ($normalized !== '') {
                $allowedEmails[] = $normalized;
            }
        }
    }

    if (in_array($dbEmail, $allowedEmails, true)) {
        return $userRow;
    }

    if (debugIsStagingHost() && debugIsRegistered($pdo, (int)$userRow['id'])) {
        return $userRow;
    }

    return null;
}

/**
 * セッションと DB からログインユーザーを検証し、管理権限のあるユーザー行を返す。
 *
 * @param bool $htmlNotFound true の場合は許可外時にデザイン済み 404 ページを返す（ブラウザ向けページ用）。
 *                           false（既定）の場合は従来どおり 404 JSON を返す（API 用）。
 * @return array{id: int, name: string, email: string}
 */
function requireSpotAdminUser(PDO $pdo, bool $htmlNotFound = false): array
{
    $user = findSpotAdminUser($pdo);
    if ($user === null) {
        if ($htmlNotFound) {
            spotAdminNotFoundPage();
        }
        spotAdminNotFound();
    }

    return $user;
}
