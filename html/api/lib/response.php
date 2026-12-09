<?php
declare(strict_types=1);

/**
 * JSONレスポンスを出力して終了する。
 */
function jsonResponse(array $data, int $status = 200): void {
    http_response_code($status);
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * セッションからログイン中のユーザーIDを取得する（未ログイン時は null）。
 */
function getSessionUserId(): ?int {
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    $raw = $_SESSION['user']['id'] ?? $_SESSION['user_id'] ?? $_SESSION['id'] ?? null;
    if ($raw === null || $raw === '' || !is_numeric($raw)) {
        return null;
    }
    $id = (int)$raw;
    return $id > 0 ? $id : null;
}
