<?php
declare(strict_types=1);

/*
 * ステージング専用「クロに意見を聞く」API 設定。
 * シークレット（KURO_OPINION_TOKEN）はコードに直書きせず、環境変数またはローカル .env から読み込む。
 * 本番環境（compose.prod.yaml）では使用しない。
 */

/**
 * 環境変数・$_ENV・$_SERVER・ローカル .env の順に設定値を取得する。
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

$readPositiveIntEnv = static function (string $key, int $default) use ($readEnvValue): int {
    $raw = $readEnvValue($key);
    if ($raw !== '' && ctype_digit($raw)) {
        $num = (int)$raw;
        if ($num > 0) {
            return $num;
        }
    }
    return $default;
};

$readNonNegativeIntEnv = static function (string $key, int $default) use ($readEnvValue): int {
    $raw = $readEnvValue($key);
    if ($raw !== '' && ctype_digit($raw)) {
        return (int)$raw;
    }
    return $default;
};

$stateFile = $readEnvValue('KURO_OPINION_STATE_FILE');
if ($stateFile === '') {
    $stateFile = sys_get_temp_dir() . '/tryth_kuro_opinion_state.json';
}

$rateLimitFile = $readEnvValue('KURO_OPINION_RATE_LIMIT_FILE');
if ($rateLimitFile === '') {
    $rateLimitFile = sys_get_temp_dir() . '/tryth_kuro_opinion_ratelimit.json';
}

return [
    'token' => $readEnvValue('KURO_OPINION_TOKEN'),
    'allowed_hosts' => [
        'stage-map-riddle.zyuuuukak1n.dev',
        'localhost',
        '127.0.0.1',
        '::1',
    ],
    'standby_ttl' => $readPositiveIntEnv('KURO_OPINION_STANDBY_TTL', 180),
    'answering_ttl' => $readPositiveIntEnv('KURO_OPINION_ANSWERING_TTL', 90),
    'rate_limit_sec' => $readNonNegativeIntEnv('KURO_OPINION_RATE_LIMIT_SEC', 10),
    'max_text_length' => 2000,
    'state_file' => $stateFile,
    'rate_limit_file' => $rateLimitFile,
];
