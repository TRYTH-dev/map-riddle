<?php
declare(strict_types=1);

function partnerPortalGenerateToken(): string
{
    return bin2hex(random_bytes(32));
}

function partnerPortalFindByToken(PDO $pdo, ?string $token): ?array
{
    if (!preg_match('/^[A-Fa-f0-9]{64}$/D', $token ?? '')) {
        return null;
    }
    $hash = hash('sha256', $token);
    $stmt = $pdo->prepare('SELECT id, name, access_token_hash FROM partners
        WHERE access_token_hash = ? AND is_active = 1');
    $stmt->execute([$hash]);
    $partner = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$partner || !hash_equals($partner['access_token_hash'], $hash)) {
        return null;
    }
    unset($partner['access_token_hash']);
    return $partner;
}

function partnerPortalSessionPartner(PDO $pdo): ?array
{
    $session = $_SESSION['partner_portal'] ?? null;
    if (!isset($session['partner_id'])) {
        return null;
    }
    $stmt = $pdo->prepare('SELECT p.id, p.name FROM partners p
        WHERE p.id = ? AND p.is_active = 1 AND (? IS NULL OR EXISTS (
            SELECT 1 FROM partner_credentials c
            WHERE c.partner_id = p.id AND c.id = ? AND c.is_active = 1
        ))');
    $credentialId = $session['credential_id'] ?? null;
    $stmt->execute([$session['partner_id'], $credentialId, $credentialId]);
    $partner = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$partner) {
        unset($_SESSION['partner_portal']);
        return null;
    }
    return $partner;
}

function partnerPortalGeneratePassword(): string
{
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    $password = '';
    for ($i = 0; $i < 16; $i++) {
        $password .= $alphabet[random_int(0, strlen($alphabet) - 1)];
    }
    return $password;
}

function partnerPortalClientIp(): string
{
    // Only Cloudflare and the reverse proxy can reach this deployment, so we trust their headers.
    $ip = trim($_SERVER['HTTP_CF_CONNECTING_IP'] ?? '');
    if (filter_var($ip, FILTER_VALIDATE_IP) !== false) {
        return $ip;
    }

    $ip = trim(explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '', 2)[0]);
    if (filter_var($ip, FILTER_VALIDATE_IP) !== false) {
        return $ip;
    }

    return $_SERVER['REMOTE_ADDR'] ?? '';
}

function partnerPortalAttemptBlocked(PDO $pdo, string $loginId, string $ip): bool
{
    $stmt = $pdo->prepare('SELECT COUNT(CASE WHEN login_id = ? THEN 1 END) >= 10
        OR COUNT(CASE WHEN ip_address = ? THEN 1 END) >= 10 FROM partner_login_attempts
        WHERE success = 0 AND attempted_at >= NOW() - INTERVAL 15 MINUTE
        AND (login_id = ? OR ip_address = ?)');
    $stmt->execute([$loginId, $ip, $loginId, $ip]);
    return (bool)$stmt->fetchColumn();
}

function partnerPortalRecordAttempt(PDO $pdo, string $loginId, string $ip, bool $success): void
{
    $stmt = $pdo->prepare('INSERT INTO partner_login_attempts (login_id, ip_address, success)
        VALUES (?, ?, ?)');
    $stmt->execute([$loginId, $ip, (int)$success]);
}
