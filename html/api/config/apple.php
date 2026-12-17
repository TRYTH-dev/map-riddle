<?php

// Sign in with Apple 設定（google.php と同じ流儀で環境変数から読む）
//
// 必要な値は Apple Developer ポータルで発行する:
// - APPLE_TEAM_ID:        Membership ページに表示される Team ID
// - APPLE_SERVICES_ID:    Sign in with Apple 用 Services ID の Identifier
// - APPLE_KEY_ID:         Sign in with Apple 用キー（.p8）の Key ID
// - APPLE_PRIVATE_KEY_PATH: ダウンロードした .p8 ファイルのサーバー上の配置パス
//                         （Web公開されない場所に置き、ファイル自体はコミットしない）
// - APPLE_REDIRECT_URI:   Services ID に登録した Return URL と完全一致させる

$appleTeamId = getenv('APPLE_TEAM_ID');
$appleServicesId = getenv('APPLE_SERVICES_ID');
$appleKeyId = getenv('APPLE_KEY_ID');
$applePrivateKeyPath = getenv('APPLE_PRIVATE_KEY_PATH');
$appleRedirectUri = getenv('APPLE_REDIRECT_URI');

if (
    !$appleTeamId ||
    !$appleServicesId ||
    !$appleKeyId ||
    !$applePrivateKeyPath ||
    !$appleRedirectUri
) {
    throw new RuntimeException(
        'Apple Sign In configuration is missing.'
    );
}

return [
    'team_id' => $appleTeamId,
    'services_id' => $appleServicesId,
    'key_id' => $appleKeyId,
    'private_key_path' => $applePrivateKeyPath,
    'redirect_uri' => $appleRedirectUri,

    'authorization_endpoint' =>
        'https://appleid.apple.com/auth/authorize',

    'token_endpoint' =>
        'https://appleid.apple.com/auth/token',

    'jwks_endpoint' =>
        'https://appleid.apple.com/auth/keys',
];
