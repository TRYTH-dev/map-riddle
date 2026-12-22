<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function campaignCreateError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function campaignCreateDate($value, string $field): string
{
    if (is_string($value) && strpos($value, "\0") === false) {
        foreach (['Y-m-d H:i:s', 'Y-m-d H:i'] as $format) {
            $date = DateTimeImmutable::createFromFormat('!' . $format, $value);
            if ($date && $date->format($format) === $value && (int)$date->format('Y') >= 1000) {
                return $date->format('Y-m-d H:i:s');
            }
        }
    }
    campaignCreateError(400, 'invalid ' . $field);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    campaignCreateError(405, 'method not allowed');
}

try {
    require_once dirname(__DIR__, 2) . '/config/db.php';
    require_once dirname(__DIR__, 2) . '/lib/admin_guard.php';

    $pdo = getDbConnection();
    $admin = requireSpotAdminUser($pdo);

    $input = json_decode((string)file_get_contents('php://input'));
    if (!$input instanceof stdClass) {
        campaignCreateError(400, 'invalid payload');
    }

    foreach (['title' => 191, 'body' => 2000] as $field => $limit) {
        $value = $input->$field ?? null;
        if (!is_string($value) || $value === '' || mb_strlen($value, 'UTF-8') > $limit) {
            campaignCreateError(400, 'invalid ' . $field);
        }
    }
    $announcementId = $input->announcement_id ?? null;
    if (property_exists($input, 'announcement_id')) {
        if (!is_int($announcementId) || $announcementId <= 0) {
            campaignCreateError(400, 'invalid announcement_id');
        }
        $stmt = $pdo->prepare('SELECT id FROM announcements WHERE id = ?');
        $stmt->execute([$announcementId]);
        if (!$stmt->fetchColumn()) {
            campaignCreateError(400, 'announcement not found');
        }
    }

    $dataJson = null;
    if (property_exists($input, 'data')) {
        if (!$input->data instanceof stdClass) {
            campaignCreateError(400, 'invalid data');
        }
        $dataJson = json_encode($input->data, JSON_UNESCAPED_UNICODE);
    }
    $sendAt = property_exists($input, 'send_at')
        ? campaignCreateDate($input->send_at, 'send_at')
        : date('Y-m-d H:i:s');

    $stmt = $pdo->prepare("
        INSERT INTO push_campaigns
            (announcement_id, title, body, data_json, audience, send_at, status, created_by)
        VALUES (?, ?, ?, ?, 'all', ?, 'scheduled', ?)
    ");
    $stmt->execute([$announcementId, $input->title, $input->body, $dataJson, $sendAt, $admin['id']]);
    $id = (int)$pdo->lastInsertId();

    echo json_encode(['status' => 'ok', 'id' => $id], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('[admin/campaigns/create] ' . $e->getMessage());
    campaignCreateError(500, 'internal server error');
}
