<?php
declare(strict_types=1);

/**
 * Standaloneアプリ用APIサーバーの共通ブートストラップ。
 *
 * 設定値の優先順位:
 *   1. 実環境変数（Docker / PHP-FPM / Apache SetEnv 等）
 *   2. ドキュメントルートの1つ上の階層の .env（Web公開されない）
 *   3. MAP_RIDDLE_ENV_FILE で指定したファイル
 *
 * .env をドキュメントルートの中に置かないこと。
 */

function loadEnvFileOnce(): void
{
    static $loaded = false;
    if ($loaded) {
        return;
    }
    $loaded = true;

    $candidates = [];
    $explicit = getenv('MAP_RIDDLE_ENV_FILE');
    if (is_string($explicit) && $explicit !== '') {
        $candidates[] = $explicit;
    }
    // api/lib -> ドキュメントルートの1つ上の階層の .env
    $candidates[] = dirname(__DIR__, 3) . '/.env';

    foreach ($candidates as $path) {
        if (!is_file($path) || !is_readable($path)) {
            continue;
        }
        $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (!is_array($lines)) {
            continue;
        }
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '#')) {
                continue;
            }
            $parts = explode('=', $trimmed, 2);
            if (count($parts) !== 2) {
                continue;
            }
            $key = trim($parts[0]);
            if (!preg_match('/^[A-Z][A-Z0-9_]*$/', $key)) {
                continue;
            }
            // 実環境変数が既にある場合は上書きしない。
            $existing = getenv($key);
            if (is_string($existing) && $existing !== '') {
                continue;
            }
            $value = trim($parts[1]);
            if (strlen($value) >= 2 &&
                (($value[0] === '"' && str_ends_with($value, '"')) ||
                 ($value[0] === "'" && str_ends_with($value, "'")))) {
                $value = substr($value, 1, -1);
            }
            putenv($key . '=' . $value);
            $_ENV[$key] = $value;
        }
        break;
    }
}

function envValue(string $key, string $default = ''): string
{
    loadEnvFileOnce();
    $value = getenv($key);
    if (is_string($value) && $value !== '') {
        return $value;
    }
    if (isset($_ENV[$key]) && is_string($_ENV[$key]) && $_ENV[$key] !== '') {
        return $_ENV[$key];
    }
    if (isset($_SERVER[$key]) && is_string($_SERVER[$key]) && $_SERVER[$key] !== '') {
        return $_SERVER[$key];
    }
    return $default;
}

/**
 * API共通のセッション開始。
 * Androidは exchange_token.php が返したセッションIDを暗号化保存し、
 * 以後のAPI送信で PHPSESSID Cookie として付ける。
 * ローカルHTTP検証時のみ SESSION_COOKIE_SECURE=0 でSecure属性を外せる。
 */
function startApiSession(int $cookieLifetime = 2592000): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.gc_maxlifetime', '2592000');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_set_cookie_params([
        'lifetime' => $cookieLifetime,
        'path' => '/',
        'secure' => envValue('SESSION_COOKIE_SECURE', '1') !== '0',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}
