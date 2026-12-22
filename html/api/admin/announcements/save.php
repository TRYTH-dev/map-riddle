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

function announcementSaveError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function announcementSaveDate($value, string $field): string
{
    if (is_string($value) && strpos($value, "\0") === false) {
        foreach (['Y-m-d H:i:s', 'Y-m-d H:i'] as $format) {
            $date = DateTimeImmutable::createFromFormat('!' . $format, $value);
            if ($date && $date->format($format) === $value && (int)$date->format('Y') >= 1000) {
                return $date->format('Y-m-d H:i:s');
            }
        }
    }
    announcementSaveError(400, 'invalid ' . $field);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    announcementSaveError(405, 'method not allowed');
}

try {
    require_once dirname(__DIR__, 2) . '/config/db.php';
    require_once dirname(__DIR__, 2) . '/lib/admin_guard.php';

    $pdo = getDbConnection();
    $admin = requireSpotAdminUser($pdo);

    $input = json_decode((string)file_get_contents('php://input'));
    if (!$input instanceof stdClass) {
        announcementSaveError(400, 'invalid payload');
    }

    foreach (['title' => 191, 'body' => 5000] as $field => $limit) {
        $value = $input->$field ?? null;
        if (!is_string($value) || $value === '' || mb_strlen($value, 'UTF-8') > $limit) {
            announcementSaveError(400, 'invalid ' . $field);
        }
    }
    $id = $input->id ?? null;
    if (property_exists($input, 'id') && (!is_int($id) || $id <= 0)) {
        announcementSaveError(400, 'invalid id');
    }
    $partnerId = $input->partner_id ?? null;
    if ($partnerId !== null && (!is_int($partnerId) || $partnerId <= 0)) {
        announcementSaveError(400, 'invalid partner_id');
    }
    if (!in_array($input->type ?? null, ['info', 'tieup', 'survey'], true)) {
        announcementSaveError(400, 'invalid type');
    }
    if (!in_array($input->link_type ?? null, ['none', 'url', 'screen', 'survey'], true)) {
        announcementSaveError(400, 'invalid link_type');
    }
    $link = $input->link_value ?? null;
    if (property_exists($input, 'link_value') && (!is_string($link) || mb_strlen($link, 'UTF-8') > 255)) {
        announcementSaveError(400, 'invalid link_value');
    }
    if ($input->link_type !== 'none' && trim((string)$link) === '') {
        announcementSaveError(400, 'link_value required');
    }

    $popup = property_exists($input, 'is_popup') ? $input->is_popup : 0;
    $priority = property_exists($input, 'priority') ? $input->priority : 0;
    $status = property_exists($input, 'status') ? $input->status : 'draft';
    if (!in_array($popup, [true, false, 0, 1], true)) {
        announcementSaveError(400, 'invalid is_popup');
    }
    if (!is_int($priority) || $priority < -100 || $priority > 100) {
        announcementSaveError(400, 'invalid priority');
    }
    if (!in_array($status, ['draft', 'published', 'archived'], true)) {
        announcementSaveError(400, 'invalid status');
    }
    $start = isset($input->starts_at) ? announcementSaveDate($input->starts_at, 'starts_at') : null;
    $end = isset($input->ends_at) ? announcementSaveDate($input->ends_at, 'ends_at') : null;
    if ($start !== null && $end !== null && $end <= $start) {
        announcementSaveError(400, 'ends_at must be after starts_at');
    }

    $params = [
        $partnerId, $input->type, $input->title, $input->body, $input->link_type,
        $link, (int)$popup, $priority, $status, $start, $end,
    ];
    if ($id === null) {
        $stmt = $pdo->prepare('
            INSERT INTO announcements
                (partner_id, type, title, body, link_type, link_value, is_popup,
                 priority, status, starts_at, ends_at, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ');
        $params[] = $admin['id'];
        $stmt->execute($params);
        $id = (int)$pdo->lastInsertId();
    } else {
        $stmt = $pdo->prepare('
            UPDATE announcements SET partner_id = ?, type = ?, title = ?, body = ?,
                link_type = ?, link_value = ?, is_popup = ?, priority = ?, status = ?,
                starts_at = ?, ends_at = ?
            WHERE id = ?
        ');
        $params[] = $id;
        $stmt->execute($params);
        // 値が変わらない場合も更新件数は 0 になる。
        if ($stmt->rowCount() === 0) {
            $check = $pdo->prepare('SELECT id FROM announcements WHERE id = ?');
            $check->execute([$id]);
            if (!$check->fetchColumn()) {
                announcementSaveError(404, 'announcement not found');
            }
        }
    }

    echo json_encode(['status' => 'ok', 'id' => $id], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('[admin/announcements/save] ' . $e->getMessage());
    announcementSaveError(500, 'internal server error');
}
