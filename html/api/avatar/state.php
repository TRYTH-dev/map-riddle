<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode([
        'status'  => 'error',
        'message' => 'Method Not Allowed',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../lib/progress.php';

/**
 * ユーザーの現在レベルを解決する（user_progress.level 優先、無ければ既存進捗ロジックで算出）。
 */
function avatarStateResolveUserLevel(PDO $pdo, int $userId): int
{
    $stmt = $pdo->prepare('SELECT xp_total, level FROM user_progress WHERE user_id = :user_id LIMIT 1');
    $stmt->execute([':user_id' => $userId]);
    $row = $stmt->fetch();

    if ($row) {
        $rowLevel = max(1, (int)$row['level']);
        $xpTotal = max(0, (int)$row['xp_total']);
        $calcLevel = 1;
        if ($xpTotal > 0) {
            try {
                $calcLevel = max(1, progressCappedLevel($pdo, $xpTotal));
            } catch (Throwable $e) {
                $calcLevel = max(1, progressLevelForXp($xpTotal));
            }
        }
        return max($rowLevel, $calcLevel);
    }

    try {
        $summary = progressBuildSummary($pdo, $userId);
        return max(1, (int)$summary['level']);
    } catch (Throwable $e) {
        return 1;
    }
}

/**
 * level / badge_count 条件を満たす部位を user_unlocked_parts へ自動記録する。
 *
 * @param array<int, array<string, mixed>> $allParts
 */
function avatarStateSyncAutoUnlocks(PDO $pdo, int $userId, int $userLevel, int $badgeCount, array $allParts): void
{
    $stmtInsert = $pdo->prepare('
        INSERT IGNORE INTO user_unlocked_parts (user_id, part_id)
        VALUES (:user_id, :part_id)
    ');

    foreach ($allParts as $part) {
        $unlockType = (string)$part['unlock_type'];
        $unlockValue = (int)$part['unlock_value'];
        $shouldUnlock = ($unlockType === 'level' && $userLevel >= $unlockValue)
            || ($unlockType === 'badge_count' && $badgeCount >= $unlockValue);

        if ($shouldUnlock) {
            $stmtInsert->execute([
                ':user_id' => $userId,
                ':part_id' => (int)$part['id'],
            ]);
        }
    }
}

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

    $userLevel = avatarStateResolveUserLevel($pdo, $userId);

    $stmtBadge = $pdo->prepare('SELECT COUNT(*) FROM user_badges WHERE user_id = :user_id');
    $stmtBadge->execute([':user_id' => $userId]);
    $badgeCount = (int)$stmtBadge->fetchColumn();

    $stmtParts = $pdo->query('
        SELECT
            id,
            code,
            name,
            slot,
            image_front,
            image_right,
            image_back,
            image_left,
            unlock_type,
            unlock_value,
            sort_order
        FROM avatar_parts
        ORDER BY sort_order ASC, id ASC
    ');
    $allParts = $stmtParts->fetchAll();

    avatarStateSyncAutoUnlocks($pdo, $userId, $userLevel, $badgeCount, $allParts);

    $partsById = [];
    $partsByCode = [];
    foreach ($allParts as $part) {
        $partsById[(int)$part['id']] = $part;
        $partsByCode[(string)$part['code']] = $part;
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

    $equippedParts = [];
    foreach ($defaultCodes as $slot => $defaultCode) {
        if (array_key_exists($slot, $savedBySlot)) {
            $savedPartId = $savedBySlot[$slot];
            if ($savedPartId === null && in_array($slot, $nullableSlots, true)) {
                $equippedParts[$slot] = null;
                continue;
            }
            if ($savedPartId !== null && isset($partsById[$savedPartId]) && (string)$partsById[$savedPartId]['slot'] === $slot) {
                $equippedParts[$slot] = $partsById[$savedPartId];
                continue;
            }
        }

        $equippedParts[$slot] = ($defaultCode !== null && isset($partsByCode[$defaultCode]))
            ? $partsByCode[$defaultCode]
            : null;
    }

    $layerOrder = ['bottoms', 'shoes', 'tops', 'hair', 'hat', 'accessory'];
    $directions = ['front', 'right', 'back', 'left'];
    $layers = [];

    foreach ($directions as $dir) {
        $dirLayers = ["assets/avatar_parts/base_{$dir}.png"];
        $dirCol = "image_{$dir}";

        foreach ($layerOrder as $slot) {
            $part = $equippedParts[$slot] ?? null;
            if ($part === null) {
                continue;
            }

            $dirPath = isset($part[$dirCol]) && is_string($part[$dirCol]) && trim($part[$dirCol]) !== ''
                ? trim($part[$dirCol])
                : null;
            $frontPath = isset($part['image_front']) && is_string($part['image_front']) && trim($part['image_front']) !== ''
                ? trim($part['image_front'])
                : null;

            $resolvedPath = $dirPath ?? $frontPath;
            if ($resolvedPath !== null) {
                $dirLayers[] = $resolvedPath;
            }
        }

        $layers[$dir] = $dirLayers;
    }

    echo json_encode([
        'status'       => 'success',
        'logged_in'    => true,
        'level'        => $userLevel,
        'display_name' => 'たびびと',
        'layers'       => $layers,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('avatar/state error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'アバター状態の取得に失敗しました',
    ], JSON_UNESCAPED_UNICODE);
}
