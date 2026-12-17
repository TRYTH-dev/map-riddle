<?php
declare(strict_types=1);

/*
 * Sign in with Apple の検証ロジック（id_token 署名検証・クライアントシークレット生成）の単体テスト。
 * Apple の実サーバーには接続せず、テスト用の鍵ペアをその場で生成して検証する。
 * 実行方法: php tests/apple_jwt_unit.php
 */

require_once __DIR__ . '/../html/api/auth/apple/apple_client.php';

$passCount = 0;
$failCount = 0;

function assertTrue(bool $cond, string $label, string $detail = ''): void
{
    global $passCount, $failCount;
    if ($cond) {
        $passCount++;
        echo "[PASS] {$label}\n";
    } else {
        $failCount++;
        $suffix = $detail !== '' ? " ({$detail})" : '';
        echo "[FAIL] {$label}{$suffix}\n";
    }
}

function assertThrows(callable $fn, string $label): void
{
    try {
        $fn();
        assertTrue(false, $label, '例外が発生しなかった');
    } catch (Throwable $e) {
        assertTrue(true, $label);
    }
}

$tmpDir = sys_get_temp_dir() . '/apple_unit_' . bin2hex(random_bytes(4));
mkdir($tmpDir, 0775, true);
$p8File = $tmpDir . '/AuthKey_TEST.p8';

register_shutdown_function(static function () use ($tmpDir, $p8File): void {
    @unlink($p8File);
    @rmdir($tmpDir);
});

// --- テスト用 RSA 鍵ペア（Apple の署名鍵の代わり）と JWKS を用意 ---

$rsaKey = openssl_pkey_new([
    'private_key_bits' => 2048,
    'private_key_type' => OPENSSL_KEYTYPE_RSA,
]);
assertTrue($rsaKey !== false, 'RSA鍵ペア生成');
$rsaDetails = openssl_pkey_get_details($rsaKey);
$testJwks = [
    'keys' => [
        [
            'kty' => 'RSA',
            'kid' => 'test-key-1',
            'use' => 'sig',
            'alg' => 'RS256',
            'n' => appleBase64UrlEncode($rsaDetails['rsa']['n']),
            'e' => appleBase64UrlEncode($rsaDetails['rsa']['e']),
        ],
    ],
];

$makeToken = static function (array $claims, string $kid = 'test-key-1') use ($rsaKey): string {
    $header = ['alg' => 'RS256', 'kid' => $kid, 'typ' => 'JWT'];
    $signingInput = appleBase64UrlEncode((string)json_encode($header))
        . '.' . appleBase64UrlEncode((string)json_encode($claims));
    $signature = '';
    openssl_sign($signingInput, $signature, $rsaKey, OPENSSL_ALGO_SHA256);
    return $signingInput . '.' . appleBase64UrlEncode($signature);
};

$baseClaims = [
    'iss' => 'https://appleid.apple.com',
    'aud' => 'com.example.mapriddle.web',
    'exp' => time() + 600,
    'iat' => time(),
    'sub' => '001234.abcdef.5678',
    'email' => 'user@privaterelay.appleid.com',
    'nonce' => 'nonce-abc',
];

// 1. 正常な id_token は検証が通り、クレームが返る
$claims = appleVerifyIdToken($makeToken($baseClaims), 'com.example.mapriddle.web', 'nonce-abc', $testJwks);
assertTrue($claims['sub'] === '001234.abcdef.5678', 'id_token: 正常系で sub が返る');

// 2. nonce を要求しない場合は nonce クレームが無くても通る
$noNonceClaims = $baseClaims;
unset($noNonceClaims['nonce']);
$claims2 = appleVerifyIdToken($makeToken($noNonceClaims), 'com.example.mapriddle.web', null, $testJwks);
assertTrue($claims2['sub'] === '001234.abcdef.5678', 'id_token: nonce 未要求なら無くても通る');

// 3. ペイロード改ざんは署名検証で落ちる
$validToken = $makeToken($baseClaims);
$tokenParts = explode('.', $validToken);
$tamperedPayload = $baseClaims;
$tamperedPayload['sub'] = '999999.attacker';
$tamperedToken = $tokenParts[0] . '.' . appleBase64UrlEncode((string)json_encode($tamperedPayload)) . '.' . $tokenParts[2];
assertThrows(
    static fn() => appleVerifyIdToken($tamperedToken, 'com.example.mapriddle.web', 'nonce-abc', $testJwks),
    'id_token: 改ざんされたペイロードを拒否'
);

// 4. aud 不一致は落ちる
assertThrows(
    static fn() => appleVerifyIdToken($makeToken($baseClaims), 'com.example.other', 'nonce-abc', $testJwks),
    'id_token: aud 不一致を拒否'
);

// 5. 期限切れは落ちる
$expiredClaims = $baseClaims;
$expiredClaims['exp'] = time() - 10;
assertThrows(
    static fn() => appleVerifyIdToken($makeToken($expiredClaims), 'com.example.mapriddle.web', 'nonce-abc', $testJwks),
    'id_token: 期限切れを拒否'
);

// 6. nonce 不一致は落ちる
assertThrows(
    static fn() => appleVerifyIdToken($makeToken($baseClaims), 'com.example.mapriddle.web', 'nonce-xyz', $testJwks),
    'id_token: nonce 不一致を拒否'
);

// 7. 未知の kid は落ちる
assertThrows(
    static fn() => appleVerifyIdToken($makeToken($baseClaims, 'unknown-kid'), 'com.example.mapriddle.web', 'nonce-abc', $testJwks),
    'id_token: 未知の kid を拒否'
);

// 8. iss 不一致は落ちる
$badIssClaims = $baseClaims;
$badIssClaims['iss'] = 'https://example.com';
assertThrows(
    static fn() => appleVerifyIdToken($makeToken($badIssClaims), 'com.example.mapriddle.web', 'nonce-abc', $testJwks),
    'id_token: iss 不一致を拒否'
);

// --- クライアントシークレット（ES256）生成の検証 ---

$ecKey = openssl_pkey_new([
    'curve_name' => 'prime256v1',
    'private_key_type' => OPENSSL_KEYTYPE_EC,
]);
assertTrue($ecKey !== false, 'EC鍵ペア生成');
openssl_pkey_export($ecKey, $ecPrivatePem);
file_put_contents($p8File, $ecPrivatePem);

$secret = appleGenerateClientSecret([
    'team_id' => 'TEAM123456',
    'services_id' => 'com.example.mapriddle.web',
    'key_id' => 'KEY1234567',
    'private_key_path' => $p8File,
]);
$secretParts = explode('.', $secret);
assertTrue(count($secretParts) === 3, 'client secret: JWT の3部構成になっている');

$secretHeader = json_decode(appleBase64UrlDecode($secretParts[0]), true);
$secretPayload = json_decode(appleBase64UrlDecode($secretParts[1]), true);
assertTrue(($secretHeader['alg'] ?? '') === 'ES256', 'client secret: alg は ES256');
assertTrue(($secretHeader['kid'] ?? '') === 'KEY1234567', 'client secret: kid が Key ID');
assertTrue(($secretPayload['iss'] ?? '') === 'TEAM123456', 'client secret: iss が Team ID');
assertTrue(($secretPayload['sub'] ?? '') === 'com.example.mapriddle.web', 'client secret: sub が Services ID');
assertTrue(($secretPayload['aud'] ?? '') === 'https://appleid.apple.com', 'client secret: aud が Apple');
assertTrue(
    isset($secretPayload['exp'], $secretPayload['iat']) && $secretPayload['exp'] > $secretPayload['iat'],
    'client secret: exp が iat より後'
);

// raw 形式（64バイト = r 32 + s 32）の署名を DER に戻して公開鍵で検証する
$rawSignature = appleBase64UrlDecode($secretParts[2]);
assertTrue(strlen($rawSignature) === 64, 'client secret: 署名が raw 形式（64バイト）');
$derSignature = appleDerSequence(
    appleDerInteger(substr($rawSignature, 0, 32)) . appleDerInteger(substr($rawSignature, 32, 32))
);
$ecDetails = openssl_pkey_get_details($ecKey);
$verifyResult = openssl_verify(
    $secretParts[0] . '.' . $secretParts[1],
    $derSignature,
    $ecDetails['key'],
    OPENSSL_ALGO_SHA256
);
assertTrue($verifyResult === 1, 'client secret: 署名が EC 公開鍵で検証できる');

// 鍵ファイルが読めない場合は例外
assertThrows(
    static fn() => appleGenerateClientSecret([
        'team_id' => 'TEAM123456',
        'services_id' => 'com.example.mapriddle.web',
        'key_id' => 'KEY1234567',
        'private_key_path' => $tmpDir . '/missing.p8',
    ]),
    'client secret: 鍵ファイル欠如で例外'
);

echo "----------------------------------------\n";
echo "Total: " . ($passCount + $failCount) . " | PASS: {$passCount} | FAIL: {$failCount}\n";
exit($failCount > 0 ? 1 : 0);
