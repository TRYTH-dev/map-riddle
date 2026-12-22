<?php
declare(strict_types=1);

function pushTokenIsValid($token): bool
{
    return is_string($token) && strlen($token) >= 16 && strlen($token) <= 255
        && preg_match('/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_\-]+\]$/D', $token) === 1;
}

function pushTokenRegister(PDO $pdo, int $userId, string $token, string $platform, ?string $deviceName): void
{
    // 同じ端末でアカウントを切り替えた場合は、現在のユーザーに付け替える。
    $stmt = $pdo->prepare(
        'INSERT INTO push_tokens (user_id, token, platform, device_name, is_active, last_seen_at)
         VALUES (?, ?, ?, ?, 1, NOW())
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), platform = VALUES(platform),
                                 device_name = VALUES(device_name), is_active = 1, last_seen_at = NOW()'
    );
    $stmt->execute([$userId, $token, $platform, $deviceName]);
}

function pushTokenDisable(PDO $pdo, int $userId, string $token): void
{
    $stmt = $pdo->prepare('UPDATE push_tokens SET is_active = 0 WHERE user_id = ? AND token = ?');
    $stmt->execute([$userId, $token]);
}

function pushTokenDisableAllForUser(PDO $pdo, int $userId): void
{
    $stmt = $pdo->prepare('UPDATE push_tokens SET is_active = 0 WHERE user_id = ?');
    $stmt->execute([$userId]);
}
