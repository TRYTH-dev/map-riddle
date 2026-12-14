<?php
declare(strict_types=1);

/*
 * ステージング専用「クロに意見を聞く」機能の状態管理・タイムアウト・連投制限ロジック。
 */

/**
 * 初期状態（idle）を返す。
 */
function kuroDefaultState(int $now = 0): array
{
    return [
        'state' => 'idle',
        'text' => '',
        'opinion_id' => '',
        'updated_at' => $now,
        'expires_at' => 0,
    ];
}

/**
 * Host ヘッダからポート番号を除いた正規化ホスト名を返す。
 */
function kuroNormalizeHost(string $rawHost): string
{
    $host = strtolower(trim($rawHost));
    if ($host === '') {
        return '';
    }
    if ($host[0] === '[') {
        $end = strpos($host, ']');
        if ($end !== false) {
            return substr($host, 1, $end - 1);
        }
    }
    if (substr_count($host, ':') === 1) {
        $stripped = preg_replace('/:\d+$/', '', $host);
        return is_string($stripped) ? $stripped : $host;
    }
    return $host;
}

/**
 * クライアントIPアドレスを解決する（Cloudflare / ローカルプロキシ対応）。
 */
function kuroResolveClientIp(array $server): string
{
    $cfIp = trim((string)($server['HTTP_CF_CONNECTING_IP'] ?? ''));
    if ($cfIp !== '' && filter_var($cfIp, FILTER_VALIDATE_IP) !== false) {
        return $cfIp;
    }

    $remoteAddr = trim((string)($server['REMOTE_ADDR'] ?? ''));
    if ($remoteAddr !== '' && filter_var($remoteAddr, FILTER_VALIDATE_IP) !== false) {
        $isPublic = filter_var(
            $remoteAddr,
            FILTER_VALIDATE_IP,
            FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
        ) !== false;
        if (!$isPublic) {
            $xff = trim((string)($server['HTTP_X_FORWARDED_FOR'] ?? ''));
            if ($xff !== '') {
                $parts = explode(',', $xff);
                $first = trim($parts[0]);
                if ($first !== '' && filter_var($first, FILTER_VALIDATE_IP) !== false) {
                    return $first;
                }
            }
        }
        return $remoteAddr;
    }

    return 'unknown';
}

/**
 * 保存済み状態配列を正規化する。
 */
function kuroNormalizeStoredState($data, int $now): array
{
    if (!is_array($data)) {
        return kuroDefaultState($now);
    }
    $stateName = (string)($data['state'] ?? 'idle');
    if (!in_array($stateName, ['idle', 'standby', 'answering'], true)) {
        return kuroDefaultState($now);
    }
    return [
        'state' => $stateName,
        'text' => $stateName === 'answering' ? (string)($data['text'] ?? '') : '',
        'opinion_id' => $stateName === 'answering' ? (string)($data['opinion_id'] ?? '') : '',
        'updated_at' => (int)($data['updated_at'] ?? 0),
        'expires_at' => $stateName === 'idle' ? 0 : (int)($data['expires_at'] ?? 0),
    ];
}

/**
 * TTL 期限切れを判定し、期限切れなら idle 状態へ戻す。
 *
 * @return array{0: array, 1: bool} [有効な状態, 期限切れが発生したか]
 */
function kuroApplyExpiration(array $state, int $now): array
{
    $normalized = kuroNormalizeStoredState($state, $now);
    if (
        $normalized['state'] !== 'idle' &&
        $normalized['expires_at'] > 0 &&
        $now >= $normalized['expires_at']
    ) {
        return [kuroDefaultState($now), true];
    }
    return [$normalized, false];
}

/**
 * クライアントへ返却する公開用状態ペイロードを組み立てる。
 */
function kuroBuildPublicState(array $state, int $now): array
{
    $normalized = kuroNormalizeStoredState($state, $now);
    $remaining = ($normalized['state'] !== 'idle' && $normalized['expires_at'] > $now)
        ? ($normalized['expires_at'] - $now)
        : 0;

    return [
        'state' => $normalized['state'],
        'text' => $normalized['state'] === 'answering' ? $normalized['text'] : '',
        'opinion_id' => $normalized['state'] === 'answering' ? $normalized['opinion_id'] : '',
        'updated_at' => (int)$normalized['updated_at'],
        'expires_at' => $normalized['state'] === 'idle' ? 0 : (int)$normalized['expires_at'],
        'remaining_sec' => $remaining,
        'server_time' => $now,
    ];
}

/**
 * ロック済みファイルハンドルから JSON を読み込む。
 */
function kuroReadLockedJson($fp)
{
    rewind($fp);
    $raw = stream_get_contents($fp);
    if (!is_string($raw) || trim($raw) === '') {
        return null;
    }
    return json_decode($raw, true);
}

/**
 * ロック済みファイルハンドルへ JSON を上書き保存する。
 */
function kuroWriteLockedJson($fp, array $data): bool
{
    $json = json_encode($data, JSON_UNESCAPED_UNICODE);
    if (!is_string($json)) {
        return false;
    }
    if (!rewind($fp) || !ftruncate($fp, 0)) {
        return false;
    }
    $written = fwrite($fp, $json);
    fflush($fp);
    return $written !== false && $written === strlen($json);
}

/**
 * ファイルの親ディレクトリが存在しなければ作成を試みる。
 */
function kuroEnsureParentDir(string $filePath): void
{
    $dir = dirname($filePath);
    if ($dir !== '' && !is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
}

/**
 * 現在の共有状態を読み込む（期限切れ時は idle を永続化する）。
 */
function kuroReadState(string $stateFile, int $now): array
{
    if (!is_file($stateFile)) {
        return kuroDefaultState($now);
    }

    $fp = @fopen($stateFile, 'c+');
    if ($fp === false) {
        return kuroDefaultState($now);
    }

    try {
        if (!flock($fp, LOCK_EX)) {
            return kuroDefaultState($now);
        }
        $decoded = kuroReadLockedJson($fp);
        $loaded = kuroNormalizeStoredState($decoded, $now);
        [$effective, $expired] = kuroApplyExpiration($loaded, $now);
        if ($expired) {
            kuroWriteLockedJson($fp, $effective);
        }
        flock($fp, LOCK_UN);
        return $effective;
    } finally {
        fclose($fp);
    }
}

/**
 * 同一 IP・同一アクションの短時間連投制限を検査・記録する。
 *
 * @return array{allowed: bool, retry_after: int, error?: string}
 */
function kuroCheckAndRecordRateLimit(
    string $rateLimitFile,
    string $clientIp,
    string $action,
    int $windowSec,
    int $now
): array {
    if ($windowSec <= 0) {
        return ['allowed' => true, 'retry_after' => 0];
    }

    kuroEnsureParentDir($rateLimitFile);
    $fp = @fopen($rateLimitFile, 'c+');
    if ($fp === false) {
        return ['allowed' => false, 'retry_after' => $windowSec, 'error' => 'write_failed'];
    }

    try {
        if (!flock($fp, LOCK_EX)) {
            return ['allowed' => false, 'retry_after' => $windowSec, 'error' => 'write_failed'];
        }

        $decoded = kuroReadLockedJson($fp);
        $records = is_array($decoded) ? $decoded : [];

        $pruneCutoff = $now - max(600, $windowSec * 10);
        foreach ($records as $k => $ts) {
            if (!is_int($ts) && !is_numeric($ts)) {
                unset($records[$k]);
                continue;
            }
            if ((int)$ts < $pruneCutoff) {
                unset($records[$k]);
            }
        }

        $key = hash('sha256', $clientIp . '|' . $action);
        $lastTs = isset($records[$key]) ? (int)$records[$key] : 0;
        if ($lastTs > 0 && ($now - $lastTs) < $windowSec) {
            $retryAfter = max(1, $windowSec - ($now - $lastTs));
            flock($fp, LOCK_UN);
            return ['allowed' => false, 'retry_after' => $retryAfter];
        }

        $records[$key] = $now;
        $written = kuroWriteLockedJson($fp, $records);
        flock($fp, LOCK_UN);
        if (!$written) {
            return ['allowed' => false, 'retry_after' => $windowSec, 'error' => 'write_failed'];
        }

        return ['allowed' => true, 'retry_after' => 0];
    } finally {
        fclose($fp);
    }
}

/**
 * 状態遷移を実行してファイルへ永続化する。
 *
 * @return array{ok: bool, http_status: int, message?: string, state?: array}
 */
function kuroTransitionState(
    string $stateFile,
    string $action,
    string $text,
    array $config,
    int $now
): array {
    $standbyTtl = max(1, (int)($config['standby_ttl'] ?? 180));
    $answeringTtl = max(1, (int)($config['answering_ttl'] ?? 90));
    $maxTextLength = max(1, (int)($config['max_text_length'] ?? 2000));

    if (!in_array($action, ['standby', 'post_opinion', 'idle'], true)) {
        return ['ok' => false, 'http_status' => 400, 'message' => 'invalid action'];
    }

    if ($action === 'post_opinion') {
        $trimmed = trim($text);
        if ($trimmed === '') {
            return ['ok' => false, 'http_status' => 400, 'message' => 'text is required'];
        }
        $len = function_exists('mb_strlen') ? mb_strlen($trimmed, 'UTF-8') : strlen($trimmed);
        if ($len > $maxTextLength) {
            return ['ok' => false, 'http_status' => 400, 'message' => 'text too long'];
        }
        $text = $trimmed;
    }

    kuroEnsureParentDir($stateFile);
    $fp = @fopen($stateFile, 'c+');
    if ($fp === false) {
        return ['ok' => false, 'http_status' => 500, 'message' => 'state write failed'];
    }

    try {
        if (!flock($fp, LOCK_EX)) {
            return ['ok' => false, 'http_status' => 500, 'message' => 'state lock failed'];
        }

        $decoded = kuroReadLockedJson($fp);
        $loaded = kuroNormalizeStoredState($decoded, $now);
        [$current] = kuroApplyExpiration($loaded, $now);

        if ($action === 'standby') {
            if ($current['state'] === 'answering') {
                flock($fp, LOCK_UN);
                return [
                    'ok' => false,
                    'http_status' => 409,
                    'message' => 'cannot enter standby while answering',
                    'state' => $current,
                ];
            }
            $next = [
                'state' => 'standby',
                'text' => '',
                'opinion_id' => '',
                'updated_at' => $now,
                'expires_at' => $now + $standbyTtl,
            ];
        } elseif ($action === 'post_opinion') {
            $next = [
                'state' => 'answering',
                'text' => $text,
                'opinion_id' => 'op_' . bin2hex(random_bytes(6)),
                'updated_at' => $now,
                'expires_at' => $now + $answeringTtl,
            ];
        } else {
            $next = kuroDefaultState($now);
        }

        $written = kuroWriteLockedJson($fp, $next);
        flock($fp, LOCK_UN);

        if (!$written) {
            return ['ok' => false, 'http_status' => 500, 'message' => 'state write failed'];
        }

        return ['ok' => true, 'http_status' => 200, 'state' => $next];
    } finally {
        fclose($fp);
    }
}
