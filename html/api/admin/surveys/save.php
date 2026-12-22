<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit;
}

function tieupError(int $code, string $message): void
{
    global $pdo;
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    tieupError(405, 'method not allowed');
}

function validString($value, int $limit, bool $required = true): bool
{
    return is_string($value) && (!$required || trim($value) !== '')
        && preg_match('/^.{0,' . $limit . '}$/usD', $value) === 1;
}

function surveyDate($value): ?string
{
    if ($value === null) {
        return null;
    }
    if (is_string($value) && preg_match('/^[1-9]\d{3}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/D', $value)) {
        $format = strlen($value) === 16 ? 'Y-m-d H:i' : 'Y-m-d H:i:s';
        $date = DateTimeImmutable::createFromFormat('!' . $format, $value);
        if ($date && $date->format($format) === $value) {
            return $date->format('Y-m-d H:i:s');
        }
    }
    tieupError(400, 'invalid datetime');
}

try {
    require_once __DIR__ . '/../../config/db.php';
    require_once __DIR__ . '/../../lib/admin_guard.php';
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    $pdo = getDbConnection();
    $admin = requireSpotAdminUser($pdo);
    $query = static function (string $sql, array $params = []) use ($pdo): PDOStatement {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    };

    $data = json_decode(file_get_contents('php://input'));
    if (!is_object($data)) {
        tieupError(400, 'invalid body');
    }
    $id = $data->id ?? null;
    if (property_exists($data, 'id') && (!is_int($id) || $id <= 0)) {
        tieupError(400, 'invalid id');
    }

    $partner = $data->partner_id ?? null;
    $description = $data->description ?? null;
    $reward = property_exists($data, 'reward_coins') ? $data->reward_coins : 20;
    $status = property_exists($data, 'status') ? $data->status : 'draft';
    $start = surveyDate($data->starts_at ?? null);
    $end = surveyDate($data->ends_at ?? null);
    if (!validString($data->title ?? null, 191)
        || ($description !== null && !validString($description, 5000, false))
        || !is_int($reward) || $reward < 0 || $reward > 10000
        || !in_array($status, ['draft', 'published', 'closed'], true)
        || ($start && $end && $end <= $start)) {
        tieupError(400, 'invalid survey details');
    }
    if (!is_array($data->questions ?? null) || !$data->questions) {
        tieupError(400, 'questions required');
    }
    foreach ($data->questions as $q) {
        if (!is_object($q) || !validString($q->title ?? null, 191)
            || !in_array($q->type ?? null, ['single', 'multi', 'text', 'rating'], true)
            || (property_exists($q, 'is_required') && !is_bool($q->is_required))) {
            tieupError(400, 'invalid question');
        }
        if (in_array($q->type, ['single', 'multi'], true)) {
            if (!is_array($q->options ?? null) || count($q->options) < 2 || count($q->options) > 10) {
                tieupError(400, 'expected 2 to 10 options');
            }
            foreach ($q->options as $option) {
                if (!validString($option, 100)) {
                    tieupError(400, 'invalid option');
                }
            }
        } elseif (isset($q->options)) {
            tieupError(400, 'unexpected options');
        }
    }

    $pdo->beginTransaction();
    if ($partner !== null && (!is_int($partner) || $partner <= 0
        || !$query('SELECT id FROM partners WHERE id = ? LOCK IN SHARE MODE', [$partner])->fetchColumn())) {
        tieupError(400, 'invalid partner');
    }
    $values = [$partner, $data->title, $description, $reward, $status, $start, $end];
    if ($id === null) {
        $values[] = $admin['id'];
        $query('INSERT INTO surveys (partner_id, title, description, reward_coins, status, starts_at, ends_at, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)', $values);
        $id = (int)$pdo->lastInsertId();
    } else {
        if (!$query('SELECT id FROM surveys WHERE id = ? FOR UPDATE', [$id])->fetchColumn()) {
            tieupError(404, 'survey not found');
        }
        $values[] = $id;
        $query('UPDATE surveys SET partner_id = ?, title = ?, description = ?, reward_coins = ?,
            status = ?, starts_at = ?, ends_at = ? WHERE id = ?', $values);
        $query('DELETE FROM survey_questions WHERE survey_id = ?', [$id]);
    }
    $insert = $pdo->prepare('INSERT INTO survey_questions
        (survey_id, sort_order, type, title, options_json, is_required) VALUES (?, ?, ?, ?, ?, ?)');
    foreach ($data->questions as $index => $q) {
        $options = isset($q->options) ? json_encode($q->options, JSON_UNESCAPED_UNICODE) : null;
        $insert->execute([$id, $index, $q->type, $q->title, $options, (int)($q->is_required ?? true)]);
    }
    $pdo->commit();
    echo json_encode(['status' => 'ok', 'id' => $id], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log(__FILE__ . ' ' . $e->getMessage());
    tieupError(500, 'internal server error');
}
