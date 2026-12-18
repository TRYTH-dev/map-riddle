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
function avatarListResolveUserLevel(PDO $pdo, int $userId): int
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

    $userLevel = avatarListResolveUserLevel($pdo, $userId);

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
            unlock_type,
            unlock_value,
            sort_order
        FROM avatar_parts
        ORDER BY sort_order ASC, id ASC
    ');
    $allParts = $stmtParts->fetchAll();

    $stmtUnlocked = $pdo->prepare('
        SELECT part_id
        FROM user_unlocked_parts
        WHERE user_id = :user_id
    ');
    $stmtUnlocked->execute([':user_id' => $userId]);
    $unlockedPartIds = [];
    foreach ($stmtUnlocked->fetchAll() as $row) {
        $unlockedPartIds[(int)$row['part_id']] = true;
    }

    $stmtInsertUnlock = $pdo->prepare('
        INSERT IGNORE INTO user_unlocked_parts (user_id, part_id)
        VALUES (:user_id, :part_id)
    ');

    $partsById = [];
    $partsByCode = [];
    foreach ($allParts as $part) {
        $partId = (int)$part['id'];
        $partsById[$partId] = $part;
        $partsByCode[(string)$part['code']] = $part;

        $unlockType = (string)$part['unlock_type'];
        $unlockValue = (int)$part['unlock_value'];
        $meetsCondition = ($unlockType === 'level' && $userLevel >= $unlockValue)
            || ($unlockType === 'badge_count' && $badgeCount >= $unlockValue);

        if ($meetsCondition && !isset($unlockedPartIds[$partId])) {
            $stmtInsertUnlock->execute([
                ':user_id' => $userId,
                ':part_id' => $partId,
            ]);
            $unlockedPartIds[$partId] = true;
        }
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
    $equippedCodes = [];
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

        $equippedParts[$slot] = $resolvedPart;
        $equippedCodes[$slot] = $resolvedPart !== null ? (string)$resolvedPart['code'] : null;
    }

    $slots = [
        'tops'      => [],
        'bottoms'   => [],
        'shoes'     => [],
        'hat'       => [],
        'accessory' => [],
        'hair'      => [],
    ];

    foreach ($allParts as $part) {
        $slot = (string)$part['slot'];
        if (!array_key_exists($slot, $slots)) {
            continue;
        }

        $partId = (int)$part['id'];
        $code = (string)$part['code'];
        $unlockType = (string)$part['unlock_type'];
        $unlockValue = (int)$part['unlock_value'];

        if ($unlockType === 'initial') {
            $unlocked = true;
        } elseif ($unlockType === 'level') {
            $unlocked = ($userLevel >= $unlockValue) || isset($unlockedPartIds[$partId]);
        } elseif ($unlockType === 'badge_count') {
            $unlocked = ($badgeCount >= $unlockValue) || isset($unlockedPartIds[$partId]);
        } elseif ($unlockType === 'season') {
            // 期間限定パーツ: unlock_value の月（Asia/Tokyo）の間だけ選択可
            $unlocked = ((int)(new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo')))->format('n') === $unlockValue);
        } else {
            $unlocked = isset($unlockedPartIds[$partId]);
        }

        $imageFront = isset($part['image_front']) && is_string($part['image_front']) && trim($part['image_front']) !== ''
            ? trim($part['image_front'])
            : null;

        $slots[$slot][] = [
            'code'         => $code,
            'name'         => (string)$part['name'],
            'image_path'   => $imageFront,
            'unlock_type'  => $unlockType,
            'unlock_value' => $unlockValue,
            'unlocked'     => $unlocked,
            'equipped'     => ($equippedCodes[$slot] === $code),
        ];
    }

    $layerOrder = ['bottoms', 'shoes', 'tops', 'hair', 'hat', 'accessory'];
    $previewLayers = ['assets/avatar_parts/base_front.png'];
    foreach ($layerOrder as $slot) {
        $part = $equippedParts[$slot] ?? null;
        if ($part === null) {
            continue;
        }
        $frontPath = isset($part['image_front']) && is_string($part['image_front']) && trim($part['image_front']) !== ''
            ? trim($part['image_front'])
            : null;
        if ($frontPath !== null) {
            $previewLayers[] = $frontPath;
        }
    }

    echo json_encode([
        'status'         => 'success',
        'logged_in'      => true,
        'slots'          => $slots,
        'equipped'       => $equippedCodes,
        'preview_layers' => $previewLayers,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('avatar/list error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'アバター一覧の取得に失敗しました',
    ], JSON_UNESCAPED_UNICODE);
}
