<?php
declare(strict_types=1);

/*
 * 管理用スポット手動登録機能の許可リスト・バッジ制限設定。
 * SPOT_ADMIN_EMAILS は環境変数またはローカル .env から読み込む。
 */

$readEnvValue = static function (string $key): string {
    $val = getenv($key);
    if (is_string($val) && trim($val) !== '') {
        return trim($val);
    }
    if (isset($_ENV[$key]) && is_string($_ENV[$key]) && trim($_ENV[$key]) !== '') {
        return trim($_ENV[$key]);
    }
    if (isset($_SERVER[$key]) && is_string($_SERVER[$key]) && trim($_SERVER[$key]) !== '') {
        return trim($_SERVER[$key]);
    }

    // Docker を使わずに php -S 等でローカル検証する場合の .env フォールバック
    $envPath = dirname(__DIR__, 3) . '/.env';
    if (is_file($envPath) && is_readable($envPath)) {
        $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (is_array($lines)) {
            foreach ($lines as $line) {
                $trimmed = trim($line);
                if ($trimmed === '' || strpos($trimmed, '#') === 0) {
                    continue;
                }
                $parts = explode('=', $trimmed, 2);
                if (count($parts) === 2 && trim($parts[0]) === $key) {
                    $raw = trim($parts[1]);
                    if (
                        (strlen($raw) >= 2 && $raw[0] === '"' && $raw[strlen($raw) - 1] === '"') ||
                        (strlen($raw) >= 2 && $raw[0] === "'" && $raw[strlen($raw) - 1] === "'")
                    ) {
                        $raw = substr($raw, 1, -1);
                    }
                    return trim($raw);
                }
            }
        }
    }

    return '';
};

$rawEmails = $readEnvValue('SPOT_ADMIN_EMAILS');
$allowedEmails = [];
if ($rawEmails !== '') {
    foreach (explode(',', $rawEmails) as $part) {
        $normalized = strtolower(trim($part));
        if ($normalized !== '') {
            $allowedEmails[] = $normalized;
        }
    }
    $allowedEmails = array_values(array_unique($allowedEmails));
}

if ($allowedEmails === []) {
    $allowedEmails = ['tryth.dev@gmail.com'];
}

return [
    'allowed_emails' => $allowedEmails,
    'badge_max_dimension' => 512,
    'badge_max_bytes' => 204800,
];
