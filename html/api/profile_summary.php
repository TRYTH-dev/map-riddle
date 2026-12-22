<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/progress.php';
require_once __DIR__ . '/lib/bonus.php';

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

    $stmtParts = $pdo->query('SELECT id, code, name, slot FROM avatar_parts');
    $partsById = [];
    $partsByCode = [];
    foreach ($stmtParts->fetchAll() as $p) {
        $partsById[(int)$p['id']] = $p;
        $partsByCode[(string)$p['code']] = $p;
    }

    $stmtEquipped = $pdo->prepare('
        SELECT slot, part_id
        FROM user_avatar_parts
        WHERE user_id = :user_id
    ');
    $stmtEquipped->execute([':user_id' => $userId]);
    $savedBySlot = [];
    foreach ($stmtEquipped->fetchAll() as $row) {
        $savedBySlot[(string)$row['slot']] = $row['part_id'] !== null ? (int)$row['part_id'] : null;
    }

    $defaultCodes = [
        'tops'      => 'tops_tabi',
        'bottoms'   => 'bottoms_tabi',
        'shoes'     => 'shoes_tabi',
        'hat'       => null,
        'accessory' => 'acc_backpack',
        'hair'      => 'hair_tabi',
    ];
    $nullableSlots = ['hat', 'accessory'];

    $equipped = [];
    foreach ($defaultCodes as $slot => $defaultCode) {
        $resolvedPart = null;
        if (array_key_exists($slot, $savedBySlot)) {
            $savedPartId = $savedBySlot[$slot];
            if ($savedPartId === null && in_array($slot, $nullableSlots, true)) {
                $resolvedPart = null;
            } elseif ($savedPartId !== null && isset($partsById[$savedPartId]) && (string)$partsById[$savedPartId]['slot'] === $slot) {
                $resolvedPart = $partsById[$savedPartId];
            } elseif ($defaultCode !== null && isset($partsByCode[$defaultCode])) {
                $resolvedPart = $partsByCode[$defaultCode];
            }
        } elseif ($defaultCode !== null && isset($partsByCode[$defaultCode])) {
            $resolvedPart = $partsByCode[$defaultCode];
        }

        $equipped[$slot] = $resolvedPart !== null ? [
            'code' => (string)$resolvedPart['code'],
            'name' => (string)$resolvedPart['name'],
        ] : null;
    }

    $avatar = [
        'equipped' => $equipped,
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

    $bonus = null;
    try {
        $bonus = bonusDisplaySummary($pdo, $userId);
    } catch (Throwable $e) {
        error_log('profile_summary bonus error: ' . $e->getMessage());
    }

    echo json_encode([
        'status'        => 'success',
        'bonus'         => $bonus,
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
