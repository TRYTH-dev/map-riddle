<?php
declare(strict_types=1);

/**
 * Sign in with Apple 用クライアントライブラリ。
 *
 * - クライアントシークレット（ES256 署名 JWT）の生成
 * - 認証コードのトークン交換
 * - id_token の署名検証（Apple 公開鍵 JWKS）とクレーム検証
 *
 * 外部ライブラリに依存せず、openssl / curl のみで実装する。
 */

function appleBase64UrlEncode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function appleBase64UrlDecode(string $data): string
{
    $remainder = strlen($data) % 4;
    if ($remainder > 0) {
        $data .= str_repeat('=', 4 - $remainder);
    }
    $decoded = base64_decode(strtr($data, '-_', '+/'), true);
    if ($decoded === false) {
        throw new RuntimeException('Invalid base64url data.');
    }
    return $decoded;
}

// --- DER エンコード用ヘルパー（JWK から RSA 公開鍵 PEM を組み立てる） ---

function appleDerLength(int $length): string
{
    if ($length < 0x80) {
        return chr($length);
    }
    $bytes = '';
    while ($length > 0) {
        $bytes = chr($length & 0xFF) . $bytes;
        $length >>= 8;
    }
    return chr(0x80 | strlen($bytes)) . $bytes;
}

function appleDerInteger(string $bytes): string
{
    $bytes = ltrim($bytes, "\x00");
    if ($bytes === '') {
        $bytes = "\x00";
    }
    if ((ord($bytes[0]) & 0x80) !== 0) {
        $bytes = "\x00" . $bytes;
    }
    return "\x02" . appleDerLength(strlen($bytes)) . $bytes;
}

function appleDerSequence(string $content): string
{
    return "\x30" . appleDerLength(strlen($content)) . $content;
}

/**
 * JWK（RSA）から PEM 形式の公開鍵を構築する。
 */
function appleRsaJwkToPem(array $jwk): string
{
    if (($jwk['kty'] ?? '') !== 'RSA' || empty($jwk['n']) || empty($jwk['e'])) {
        throw new RuntimeException('Unsupported JWK.');
    }
    $modulus = appleBase64UrlDecode((string)$jwk['n']);
    $exponent = appleBase64UrlDecode((string)$jwk['e']);

    $rsaPublicKey = appleDerSequence(appleDerInteger($modulus) . appleDerInteger($exponent));
    // rsaEncryption OID: 1.2.840.113549.1.1.1, パラメータは NULL
    $algorithm = appleDerSequence("\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01" . "\x05\x00");
    $bitString = "\x03" . appleDerLength(strlen($rsaPublicKey) + 1) . "\x00" . $rsaPublicKey;
    $spki = appleDerSequence($algorithm . $bitString);

    return "-----BEGIN PUBLIC KEY-----\n"
        . chunk_split(base64_encode($spki), 64, "\n")
        . "-----END PUBLIC KEY-----\n";
}

/**
 * Apple の JWKS を取得する。1時間はファイルキャッシュを使い、
 * 取得に失敗した場合は期限切れでもキャッシュがあればそれで継続する
 * （検証のたびに外部アクセスしないための軽量化）。
 */
function appleLoadJwks(string $jwksUrl, ?string $cacheFile = null): array
{
    $cacheFile = $cacheFile ?? (sys_get_temp_dir() . '/apple_jwks_cache.json');
    $cacheTtl = 3600;

    if (is_file($cacheFile)) {
        $mtime = filemtime($cacheFile);
        if ($mtime !== false && (time() - $mtime) < $cacheTtl) {
            $cached = json_decode((string)file_get_contents($cacheFile), true);
            if (is_array($cached) && isset($cached['keys']) && is_array($cached['keys'])) {
                return $cached;
            }
        }
    }

    $ch = curl_init($jwksUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
    ]);
    $response = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($response !== false && $status === 200) {
        $jwks = json_decode((string)$response, true);
        if (is_array($jwks) && isset($jwks['keys']) && is_array($jwks['keys'])) {
            @file_put_contents($cacheFile, (string)$response, LOCK_EX);
            return $jwks;
        }
    }

    if (is_file($cacheFile)) {
        $cached = json_decode((string)file_get_contents($cacheFile), true);
        if (is_array($cached) && isset($cached['keys']) && is_array($cached['keys'])) {
            return $cached;
        }
    }

    throw new RuntimeException('Failed to load Apple JWKS.');
}

/**
 * Apple の id_token を検証し、クレームを連想配列で返す。
 * 署名（RS256）・iss・aud・exp・nonce をすべて確認し、
 * 1つでも合わなければ RuntimeException を投げる。
 *
 * $jwks を渡した場合はネットワーク取得を行わずそれを使う（単体テスト用）。
 */
function appleVerifyIdToken(string $idToken, string $audience, ?string $expectedNonce = null, ?array $jwks = null): array
{
    $parts = explode('.', $idToken);
    if (count($parts) !== 3) {
        throw new RuntimeException('Malformed id_token.');
    }
    [$encodedHeader, $encodedPayload, $encodedSignature] = $parts;

    $header = json_decode(appleBase64UrlDecode($encodedHeader), true);
    $claims = json_decode(appleBase64UrlDecode($encodedPayload), true);
    if (!is_array($header) || !is_array($claims)) {
        throw new RuntimeException('Malformed id_token JSON.');
    }
    if (($header['alg'] ?? '') !== 'RS256' || empty($header['kid']) || !is_string($header['kid'])) {
        throw new RuntimeException('Unexpected id_token header.');
    }

    $jwks = $jwks ?? appleLoadJwks('https://appleid.apple.com/auth/keys');
    $jwk = null;
    foreach (($jwks['keys'] ?? []) as $candidate) {
        if (is_array($candidate) && ($candidate['kid'] ?? '') === $header['kid']) {
            $jwk = $candidate;
            break;
        }
    }
    if ($jwk === null) {
        throw new RuntimeException('Apple signing key not found.');
    }

    $pem = appleRsaJwkToPem($jwk);
    $signature = appleBase64UrlDecode($encodedSignature);
    $verified = openssl_verify(
        $encodedHeader . '.' . $encodedPayload,
        $signature,
        $pem,
        OPENSSL_ALGO_SHA256
    );
    if ($verified !== 1) {
        throw new RuntimeException('id_token signature verification failed.');
    }

    if (($claims['iss'] ?? '') !== 'https://appleid.apple.com') {
        throw new RuntimeException('Invalid id_token issuer.');
    }
    if (($claims['aud'] ?? '') !== $audience) {
        throw new RuntimeException('Invalid id_token audience.');
    }
    if (!isset($claims['exp']) || !is_numeric($claims['exp']) || (int)$claims['exp'] <= time()) {
        throw new RuntimeException('id_token is expired.');
    }
    if (empty($claims['sub']) || !is_string($claims['sub'])) {
        throw new RuntimeException('id_token has no subject.');
    }
    if ($expectedNonce !== null && ($claims['nonce'] ?? null) !== $expectedNonce) {
        throw new RuntimeException('Invalid id_token nonce.');
    }

    return $claims;
}

/**
 * openssl_sign が返す DER 形式の ECDSA 署名を、JWS（ES256）が要求する
 * raw 形式（r と s を固定長で連結したもの）に変換する。
 */
function appleEcdsaDerToRaw(string $der, int $partLength = 32): string
{
    $offset = 0;
    $length = strlen($der);

    $readLength = static function () use ($der, &$offset, $length): int {
        if ($offset >= $length) {
            throw new RuntimeException('Invalid DER signature.');
        }
        $first = ord($der[$offset++]);
        if (($first & 0x80) === 0) {
            return $first;
        }
        $numBytes = $first & 0x7F;
        $value = 0;
        for ($i = 0; $i < $numBytes && $offset < $length; $i++) {
            $value = ($value << 8) | ord($der[$offset++]);
        }
        return $value;
    };

    if ($length < 2 || ord($der[$offset++]) !== 0x30) {
        throw new RuntimeException('Invalid DER signature.');
    }
    $readLength(); // シーケンス全体長（読み捨て）

    $parts = [];
    for ($i = 0; $i < 2; $i++) {
        if ($offset >= $length || ord($der[$offset++]) !== 0x02) {
            throw new RuntimeException('Invalid DER signature.');
        }
        $partLen = $readLength();
        $part = substr($der, $offset, $partLen);
        $offset += $partLen;
        $part = ltrim($part, "\x00");
        if (strlen($part) > $partLength) {
            throw new RuntimeException('Invalid DER signature part.');
        }
        $parts[] = str_pad($part, $partLength, "\x00", STR_PAD_LEFT);
    }

    return $parts[0] . $parts[1];
}

/**
 * クライアントシークレット（ES256 署名 JWT）を生成する。
 * 有効期限は1時間（Apple の上限は約6か月）。リクエストのたびに生成し、
 * 秘密鍵そのものはサーバー外に出ない。
 */
function appleGenerateClientSecret(array $config): string
{
    $keyPath = (string)($config['private_key_path'] ?? '');
    $privateKeyPem = $keyPath !== '' ? @file_get_contents($keyPath) : false;
    if ($privateKeyPem === false || $privateKeyPem === '') {
        throw new RuntimeException('Apple private key is not readable.');
    }
    $privateKey = openssl_pkey_get_private($privateKeyPem);
    if ($privateKey === false) {
        throw new RuntimeException('Apple private key is invalid.');
    }

    $now = time();
    $header = [
        'alg' => 'ES256',
        'kid' => (string)($config['key_id'] ?? ''),
        'typ' => 'JWT',
    ];
    $payload = [
        'iss' => (string)($config['team_id'] ?? ''),
        'iat' => $now,
        'exp' => $now + 3600,
        'aud' => 'https://appleid.apple.com',
        'sub' => (string)($config['services_id'] ?? ''),
    ];

    $signingInput = appleBase64UrlEncode((string)json_encode($header))
        . '.' . appleBase64UrlEncode((string)json_encode($payload));

    $derSignature = '';
    if (!openssl_sign($signingInput, $derSignature, $privateKey, OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('Failed to sign Apple client secret.');
    }

    return $signingInput . '.' . appleBase64UrlEncode(appleEcdsaDerToRaw($derSignature));
}

/**
 * 認証コードをトークンに交換する。失敗時は RuntimeException。
 * 戻り値はデコード済みのトークン応答（id_token を含む）。
 */
function appleExchangeCode(array $config, string $code): array
{
    $clientSecret = appleGenerateClientSecret($config);

    $ch = curl_init((string)($config['token_endpoint'] ?? 'https://appleid.apple.com/auth/token'));
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query([
            'client_id' => (string)$config['services_id'],
            'client_secret' => $clientSecret,
            'code' => $code,
            'grant_type' => 'authorization_code',
            'redirect_uri' => (string)$config['redirect_uri'],
        ]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/x-www-form-urlencoded',
        ],
        CURLOPT_TIMEOUT => 15,
    ]);

    $response = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($response === false || $status !== 200) {
        throw new RuntimeException('Apple token request failed.');
    }

    $tokenData = json_decode((string)$response, true);
    if (!is_array($tokenData) || empty($tokenData['id_token']) || !is_string($tokenData['id_token'])) {
        throw new RuntimeException('Apple token response is invalid.');
    }

    return $tokenData;
}
