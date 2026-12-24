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

    $email = $data->contact_email ?? null;
    $active = property_exists($data, 'is_active') ? $data->is_active : 1;
    if (!validString($data->name ?? null, 191) || ($email !== null && !validString($email, 191, false))
        || !in_array($active, [0, 1], true)) {
        tieupError(400, 'invalid partner details');
    }

    $pdo->beginTransaction();
    if ($id !== null) {
        if (!$query('SELECT id FROM partners WHERE id = ? FOR UPDATE', [$id])->fetchColumn()) {
            tieupError(404, 'partner not found');
        }
        $query('UPDATE partners SET name = ?, contact_email = ?, is_active = ? WHERE id = ?',
            [$data->name, $email, $active, $id]);
    } else {
        $query('INSERT INTO partners (name, contact_email, is_active) VALUES (?, ?, ?)',
            [$data->name, $email, $active]);
        $id = (int)$pdo->lastInsertId();
    }

    $links = [
        'member_user_ids' => ['users', 'partner_members', 'user_id'],
        'spot_ids' => ['spots', 'partner_spots', 'spot_id'],
    ];
    foreach ($links as $field => [$source, $table, $column]) {
        if (!property_exists($data, $field)) {
            continue;
        }
        if (!is_array($data->$field)) {
            tieupError(400, "invalid $field");
        }
        $ids = [];
        foreach ($data->$field as $ref) {
            if (!is_int($ref) || $ref <= 0) {
                tieupError(400, "invalid $field");
            }
            $ids[$ref] = $ref;
        }
        if ($ids) {
            $marks = implode(',', array_fill(0, count($ids), '?'));
            $found = $query("SELECT id FROM $source WHERE id IN ($marks) LOCK IN SHARE MODE",
                array_values($ids))->fetchAll(PDO::FETCH_COLUMN);
            if (count($found) !== count($ids)) {
                tieupError(400, "unknown id in $field");
            }
        }
        $query("DELETE FROM $table WHERE partner_id = ?", [$id]);
        $insert = $pdo->prepare("INSERT INTO $table (partner_id, $column) VALUES (?, ?)");
        foreach ($ids as $ref) {
            $insert->execute([$id, $ref]);
        }
    }
    $pdo->commit();
    echo json_encode(['status' => 'ok', 'id' => $id], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log(__FILE__ . ' ' . $e->getMessage());
    tieupError(500, 'internal server error');
}
