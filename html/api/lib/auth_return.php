<?php
declare(strict_types=1);

function authReturnSanitize(?string $raw): ?string
{
    if ($raw === null || strlen($raw) > 512 || !str_starts_with($raw, '/')
        || str_starts_with($raw, '//') || str_contains($raw, '\\')
        || preg_match('/[\x00-\x1f\x7f]|[a-z][a-z0-9+.-]*:/i', $raw)
    ) {
        return null;
    }
    return $raw;
}

function authReturnCapture(): void
{
    if (in_array($_GET['client'] ?? '', ['android', 'ios'], true)
        && isset($_GET['attempt_id'], $_GET['attempt_secret_hash'])
    ) {
        return;
    }

    $raw = $_GET['return_to'] ?? null;
    $path = authReturnSanitize(is_string($raw) ? $raw : null);
    if ($path === null) {
        unset($_SESSION['auth_return_to']);
    } else {
        $_SESSION['auth_return_to'] = $path;
    }
}

function authReturnConsume(): ?string
{
    $raw = $_SESSION['auth_return_to'] ?? null;
    unset($_SESSION['auth_return_to']);
    return authReturnSanitize(is_string($raw) ? $raw : null);
}
