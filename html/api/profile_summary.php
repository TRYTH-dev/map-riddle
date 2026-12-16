<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/progress.php';

try {
    $pdo = getDbConnection();
    $userId = progressResolveSessionUserId($pdo);

    if ($userId === null) {
        echo json_encode([
            'status'    => 'guest',
            'logged_in' => false,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $summary = progressBuildSummary($pdo, $userId);

    $stmtAvatar = $pdo->prepare('
        SELECT a.code, a.name, a.image_path
        FROM user_avatar ua
        INNER JOIN avatars a ON a.id = ua.avatar_id
        WHERE ua.user_id = :user_id
        LIMIT 1
    ');
    $stmtAvatar->execute([':user_id' => $userId]);
    $avatarRow = $stmtAvatar->fetch();

    if (!$avatarRow) {
        $stmtDefault = $pdo->prepare("SELECT code, name, image_path FROM avatars WHERE code = 'base_default' LIMIT 1");
        $stmtDefault->execute();
        $avatarRow = $stmtDefault->fetch();
    }

    $avatar = $avatarRow ? [
        'code'       => (string)$avatarRow['code'],
        'name'       => (string)$avatarRow['name'],
        'image_path' => (string)$avatarRow['image_path'],
    ] : [
        'code'       => 'base_default',
        'name'       => 'たびびとの服',
        'image_path' => 'assets/avatars/base_default.png',
    ];

    $stmtItems = $pdo->prepare('
        SELECT i.code, i.name, ui.quantity
        FROM user_items ui
        INNER JOIN items i ON i.id = ui.item_id
        WHERE ui.user_id = :user_id
          AND ui.quantity > 0
        ORDER BY i.id ASC
    ');
    $stmtItems->execute([':user_id' => $userId]);

    $items = [];
    foreach ($stmtItems->fetchAll() as $itemRow) {
        $items[] = [
            'code'     => (string)$itemRow['code'],
            'name'     => (string)$itemRow['name'],
            'quantity' => (int)$itemRow['quantity'],
        ];
    }

    echo json_encode([
        'status'        => 'success',
        'logged_in'     => true,
        'xp_total'      => $summary['xp_total'],
        'level'         => $summary['level'],
        'level_xp_base' => $summary['level_xp_base'],
        'next_level_xp' => $summary['next_level_xp'],
        'xp_to_next'    => $summary['xp_to_next'],
        'coin_balance'  => $summary['coin_balance'],
        'avatar'        => $avatar,
        'items'         => $items,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('profile_summary error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'プロフィール取得エラー',
    ], JSON_UNESCAPED_UNICODE);
}
