<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'status'  => 'error',
        'message' => 'Method Not Allowed',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../lib/progress.php';
require_once __DIR__ . '/../lib/debug_guard.php';

/**
 * ユーザーの現在レベルを解決する（user_progress.level 優先、無ければ既存進捗ロジックで算出）。
 */
function avatarSelectResolveUserLevel(PDO $pdo, int $userId): int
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
        http_response_code(401);
        echo json_encode([
            'status'  => 'error',
            'message' => 'ログインが必要です',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $rawBody = file_get_contents('php://input');
    $body = json_decode($rawBody !== false ? $rawBody : '', true);
    if (!is_array($body) || !isset($body['slot']) || !is_string($body['slot']) || !array_key_exists('code', $body)) {
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => 'リクエストパラメータが不正です',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $validSlots = ['tops', 'bottoms', 'shoes', 'hat', 'accessory', 'hair'];
    $nullableSlots = ['hat', 'accessory'];

    $slot = trim($body['slot']);
    if (!in_array($slot, $validSlots, true)) {
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => '部位スロットが不正です',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $rawCode = $body['code'];
    $partIdToSave = null;

    if ($rawCode === null) {
        if (!in_array($slot, $nullableSlots, true)) {
            http_response_code(400);
            echo json_encode([
                'status'  => 'error',
                'message' => 'この部位は未装備にできません',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $partIdToSave = null;
    } else {
        if (!is_string($rawCode)) {
            http_response_code(400);
            echo json_encode([
                'status'  => 'error',
                'message' => 'アイテムコードが不正です',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $code = trim($rawCode);
        if ($code === '') {
            http_response_code(400);
            echo json_encode([
                'status'  => 'error',
                'message' => 'アイテムコードが不正です',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $stmtPart = $pdo->prepare('
            SELECT id, code, name, slot, unlock_type, unlock_value
            FROM avatar_parts
            WHERE code = :code
            LIMIT 1
        ');
        $stmtPart->execute([':code' => $code]);
        $partRow = $stmtPart->fetch();

        if (!$partRow) {
            http_response_code(404);
            echo json_encode([
                'status'  => 'error',
                'message' => '指定されたアイテムが存在しません',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        if ((string)$partRow['slot'] !== $slot) {
            http_response_code(400);
            echo json_encode([
                'status'  => 'error',
                'message' => '指定されたスロットとアイテムが一致しません',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $partId = (int)$partRow['id'];
        $unlockType = (string)$partRow['unlock_type'];
        $unlockValue = (int)$partRow['unlock_value'];

        $unlocked = false;
        if ($unlockType === 'initial') {
            $unlocked = true;
        } elseif ($unlockType === 'season') {
            // 期間限定パーツ: unlock_value の月（Asia/Tokyo）の間だけ選択可。
            // 過去に解放記録があっても期間外は選択できない。
            $unlocked = ((int)(new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo')))->format('n') === $unlockValue);
        } else {
            $stmtUnlocked = $pdo->prepare('
                SELECT 1
                FROM user_unlocked_parts
                WHERE user_id = :user_id AND part_id = :part_id
                LIMIT 1
            ');
            $stmtUnlocked->execute([
                ':user_id' => $userId,
                ':part_id' => $partId,
            ]);
            $hasUnlockRow = ($stmtUnlocked->fetchColumn() !== false);

            if ($hasUnlockRow) {
                $unlocked = true;
            } elseif ($unlockType === 'level') {
                $userLevel = avatarSelectResolveUserLevel($pdo, $userId);
                if ($userLevel >= $unlockValue) {
                    $stmtRecord = $pdo->prepare('
                        INSERT IGNORE INTO user_unlocked_parts (user_id, part_id)
                        VALUES (:user_id, :part_id)
                    ');
                    $stmtRecord->execute([
                        ':user_id' => $userId,
                        ':part_id' => $partId,
                    ]);
                    $unlocked = true;
                }
            } elseif ($unlockType === 'badge_count') {
                $stmtBadge = $pdo->prepare('SELECT COUNT(*) FROM user_badges WHERE user_id = :user_id');
                $stmtBadge->execute([':user_id' => $userId]);
                $badgeCount = (int)$stmtBadge->fetchColumn();
                if ($badgeCount >= $unlockValue) {
                    $stmtRecord = $pdo->prepare('
                        INSERT IGNORE INTO user_unlocked_parts (user_id, part_id)
                        VALUES (:user_id, :part_id)
                    ');
                    $stmtRecord->execute([
                        ':user_id' => $userId,
                        ':part_id' => $partId,
                    ]);
                    $unlocked = true;
                }
            }
        }

        if (!$unlocked && debugIsOn($pdo, $userId)) {
            // ステージング専用デバッグモード ON の間は、未解放パーツ（季節限定の季節外れ含む）も装着できる。
            // 本番では debugIsOn() が常に false のため影響しない。
            $unlocked = true;
            debugAudit($pdo, $userId, 'part_equip_bypass', 'part:' . $code, ['slot' => $slot, 'unlock_type' => $unlockType]);
        }

        if (!$unlocked) {
            http_response_code(403);
            echo json_encode([
                'status'  => 'error',
                'message' => 'このアイテムはまだ解放されていません',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $partIdToSave = $partId;
    }

    $stmtUpsert = $pdo->prepare('
        INSERT INTO user_avatar_parts (user_id, slot, part_id)
        VALUES (:user_id, :slot, :insert_part_id)
        ON DUPLICATE KEY UPDATE part_id = :update_part_id, updated_at = CURRENT_TIMESTAMP
    ');
    $stmtUpsert->bindValue(':user_id', $userId, PDO::PARAM_INT);
    $stmtUpsert->bindValue(':slot', $slot, PDO::PARAM_STR);
    if ($partIdToSave === null) {
        $stmtUpsert->bindValue(':insert_part_id', null, PDO::PARAM_NULL);
        $stmtUpsert->bindValue(':update_part_id', null, PDO::PARAM_NULL);
    } else {
        $stmtUpsert->bindValue(':insert_part_id', $partIdToSave, PDO::PARAM_INT);
        $stmtUpsert->bindValue(':update_part_id', $partIdToSave, PDO::PARAM_INT);
    }
    $stmtUpsert->execute();

    // 更新後の全スロット装備を解決して返す
    $stmtAllParts = $pdo->query('SELECT id, code, slot FROM avatar_parts');
    $partsById = [];
    $partsByCode = [];
    foreach ($stmtAllParts->fetchAll() as $p) {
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

    $equipped = [];
    foreach ($defaultCodes as $s => $defaultCode) {
        if (array_key_exists($s, $savedBySlot)) {
            $savedPartId = $savedBySlot[$s];
            if ($savedPartId === null && in_array($s, $nullableSlots, true)) {
                $equipped[$s] = null;
                continue;
            }
            if ($savedPartId !== null && isset($partsById[$savedPartId]) && (string)$partsById[$savedPartId]['slot'] === $s) {
                $equipped[$s] = (string)$partsById[$savedPartId]['code'];
                continue;
            }
        }
        $equipped[$s] = ($defaultCode !== null && isset($partsByCode[$defaultCode])) ? $defaultCode : null;
    }

    echo json_encode([
        'status'   => 'success',
        'equipped' => $equipped,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('avatar/select error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => '装備の変更に失敗しました',
    ], JSON_UNESCAPED_UNICODE);
}
