<?php
declare(strict_types=1);

/**
 * 累計スポットクリア数の実績閾値とボーナスXPのマッピングを返す。
 *
 * @return array<int, int>
 */
function progressAchievementThresholds(): array
{
    return [
        10   => 100,
        30   => 200,
        50   => 300,
        100  => 500,
        200  => 800,
        300  => 1200,
        500  => 2000,
        1000 => 5000,
    ];
}

/**
 * セッションから正規の user_id を解決する（email 最優先 → セッション候補）。
 */
function progressResolveSessionUserId(PDO $pdo): ?int
{
    $userId = null;
    $email = $_SESSION['user']['email'] ?? $_SESSION['email'] ?? null;

    if (!empty($email)) {
        $uStmt = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $uStmt->execute([':email' => trim((string)$email)]);
        $userRow = $uStmt->fetch();
        if ($userRow && isset($userRow['id'])) {
            $userId = (int)$userRow['id'];
            $_SESSION['user_id'] = $userId;
        }
    }

    if ($userId === null) {
        foreach ([
            $_SESSION['user']['id'] ?? null,
            $_SESSION['user_id'] ?? null,
            $_SESSION['id'] ?? null,
        ] as $candidateUserId) {
            if (
                $candidateUserId !== null &&
                $candidateUserId !== '' &&
                ctype_digit((string)$candidateUserId) &&
                (int)$candidateUserId > 0 &&
                (int)$candidateUserId < 2147483647
            ) {
                $userId = (int)$candidateUserId;
                break;
            }
        }
    }

    return $userId;
}

/**
 * user_progress 行を保証し、現在の進捗行を返す。
 *
 * @return array{user_id: int, xp_total: int, level: int, coin_balance: int, created_at: string, updated_at: string}
 */
function progressEnsure(PDO $pdo, int $userId): array
{
    $stmtInsert = $pdo->prepare('INSERT IGNORE INTO user_progress (user_id) VALUES (:user_id)');
    $stmtInsert->execute([':user_id' => $userId]);

    $stmtSelect = $pdo->prepare('
        SELECT user_id, xp_total, level, coin_balance, created_at, updated_at
        FROM user_progress
        WHERE user_id = :user_id
        LIMIT 1
    ');
    $stmtSelect->execute([':user_id' => $userId]);
    $row = $stmtSelect->fetch();

    if (!$row) {
        return [
            'user_id'      => $userId,
            'xp_total'     => 0,
            'level'        => 1,
            'coin_balance' => 0,
            'created_at'   => '',
            'updated_at'   => '',
        ];
    }

    return [
        'user_id'      => (int)$row['user_id'],
        'xp_total'     => (int)$row['xp_total'],
        'level'        => max(1, (int)$row['level']),
        'coin_balance' => (int)$row['coin_balance'],
        'created_at'   => (string)($row['created_at'] ?? ''),
        'updated_at'   => (string)($row['updated_at'] ?? ''),
    ];
}

/**
 * 到達レベル L に必要な累計XPを返す: 50 × L × (L - 1)。
 */
function progressXpForLevel(int $level): int
{
    if ($level <= 1) {
        return 0;
    }

    return 50 * $level * ($level - 1);
}

/**
 * 累計XPから到達レベルを逆算して返す。
 */
function progressLevelForXp(int $xp): int
{
    if ($xp <= 0) {
        return 1;
    }

    $level = (int)floor((1.0 + sqrt(1.0 + 4.0 * ($xp / 50.0))) / 2.0);
    if ($level < 1) {
        $level = 1;
    }

    while (progressXpForLevel($level + 1) <= $xp) {
        $level++;
    }
    while ($level > 1 && progressXpForLevel($level) > $xp) {
        $level--;
    }

    return $level;
}

/**
 * 現行スポット総数から算出される最大レベルを返す。
 */
function progressMaxLevel(PDO $pdo): int
{
    $stmt = $pdo->query('SELECT COUNT(*) FROM spots');
    $spotCount = max(0, (int)$stmt->fetchColumn());

    $achievementXp = 0;
    foreach (progressAchievementThresholds() as $threshold => $bonusXp) {
        if ($threshold <= $spotCount) {
            $achievementXp += $bonusXp;
        }
    }

    $maxXp = $spotCount * 110 + $achievementXp;
    return progressLevelForXp($maxXp);
}

/**
 * 累計XPと上限レベルからキャップ済みレベルを返す。
 */
function progressCappedLevel(PDO $pdo, int $xp): int
{
    return min(progressLevelForXp($xp), progressMaxLevel($pdo));
}

/**
 * XP台帳に記録し、新規挿入された場合のみ user_progress.xp_total を加算する。
 */
function progressAwardXp(
    PDO $pdo,
    int $userId,
    string $eventType,
    int $refSpotId,
    int $refQuizId,
    int $amount
): int {
    if ($amount <= 0) {
        return 0;
    }

    $stmtEnsure = $pdo->prepare('INSERT IGNORE INTO user_progress (user_id) VALUES (:user_id)');
    $stmtEnsure->execute([':user_id' => $userId]);

    $stmtEvent = $pdo->prepare('
        INSERT IGNORE INTO xp_events (user_id, event_type, ref_spot_id, ref_quiz_id, xp_amount)
        VALUES (:user_id, :event_type, :ref_spot_id, :ref_quiz_id, :xp_amount)
    ');
    $stmtEvent->execute([
        ':user_id'     => $userId,
        ':event_type'  => $eventType,
        ':ref_spot_id' => $refSpotId,
        ':ref_quiz_id' => $refQuizId,
        ':xp_amount'   => $amount,
    ]);

    if ($stmtEvent->rowCount() <= 0) {
        return 0;
    }

    $stmtUpdate = $pdo->prepare('UPDATE user_progress SET xp_total = xp_total + :amount WHERE user_id = :user_id');
    $stmtUpdate->execute([
        ':amount'  => $amount,
        ':user_id' => $userId,
    ]);

    return $amount;
}

/**
 * コイン残高を増減し、coin_logs に記録する。
 */
function progressGrantCoins(PDO $pdo, int $userId, int $delta, string $reason, ?int $refId = null): void
{
    if ($delta === 0) {
        return;
    }

    $stmtEnsure = $pdo->prepare('INSERT IGNORE INTO user_progress (user_id) VALUES (:user_id)');
    $stmtEnsure->execute([':user_id' => $userId]);

    $stmtUpdate = $pdo->prepare('UPDATE user_progress SET coin_balance = coin_balance + :delta WHERE user_id = :user_id');
    $stmtUpdate->execute([
        ':delta'   => $delta,
        ':user_id' => $userId,
    ]);

    $stmtLog = $pdo->prepare('
        INSERT INTO coin_logs (user_id, delta, reason, ref_id)
        VALUES (:user_id, :delta, :reason, :ref_id)
    ');
    $stmtLog->execute([
        ':user_id' => $userId,
        ':delta'   => $delta,
        ':reason'  => $reason,
        ':ref_id'  => $refId,
    ]);
}

/**
 * 所持上限（max_hold）を考慮してアイテムを付与し、実際に増えた個数を返す。
 */
function progressGrantItem(
    PDO $pdo,
    int $userId,
    string $itemCode,
    int $qty,
    string $reason,
    ?int $refId = null
): int {
    if ($qty <= 0) {
        return 0;
    }

    $stmtItem = $pdo->prepare('SELECT id, max_hold FROM items WHERE code = :code LIMIT 1');
    $stmtItem->execute([':code' => $itemCode]);
    $itemRow = $stmtItem->fetch();
    if (!$itemRow) {
        return 0;
    }

    $itemId = (int)$itemRow['id'];
    $maxHold = (int)$itemRow['max_hold'];

    $stmtCurrent = $pdo->prepare('
        SELECT quantity
        FROM user_items
        WHERE user_id = :user_id AND item_id = :item_id
        LIMIT 1
        FOR UPDATE
    ');
    $stmtCurrent->execute([
        ':user_id' => $userId,
        ':item_id' => $itemId,
    ]);
    $currentRow = $stmtCurrent->fetch();
    $currentQty = $currentRow ? (int)$currentRow['quantity'] : 0;

    if ($maxHold > 0) {
        $newQty = min($maxHold, $currentQty + $qty);
        $actualAdded = max(0, $newQty - $currentQty);
    } else {
        $actualAdded = $qty;
        $newQty = $currentQty + $qty;
    }

    if ($actualAdded <= 0) {
        return 0;
    }

    $stmtUpsert = $pdo->prepare('
        INSERT INTO user_items (user_id, item_id, quantity)
        VALUES (:user_id, :item_id, :insert_qty)
        ON DUPLICATE KEY UPDATE quantity = :update_qty
    ');
    $stmtUpsert->execute([
        ':user_id'    => $userId,
        ':item_id'    => $itemId,
        ':insert_qty' => $newQty,
        ':update_qty' => $newQty,
    ]);

    $stmtLog = $pdo->prepare('
        INSERT INTO user_item_logs (user_id, item_id, delta, reason, ref_id)
        VALUES (:user_id, :item_id, :delta, :reason, :ref_id)
    ');
    $stmtLog->execute([
        ':user_id' => $userId,
        ':item_id' => $itemId,
        ':delta'   => $actualAdded,
        ':reason'  => $reason,
        ':ref_id'  => $refId,
    ]);

    return $actualAdded;
}

/**
 * 衣装（avatar）を解放する。新規解放された場合のみ true を返す。
 */
function progressUnlockAvatar(PDO $pdo, int $userId, string $avatarCode): bool
{
    $stmtAvatar = $pdo->prepare('SELECT id FROM avatars WHERE code = :code LIMIT 1');
    $stmtAvatar->execute([':code' => $avatarCode]);
    $avatarRow = $stmtAvatar->fetch();
    if (!$avatarRow) {
        return false;
    }

    $stmtUnlock = $pdo->prepare('
        INSERT IGNORE INTO user_unlocked_avatars (user_id, avatar_id)
        VALUES (:user_id, :avatar_id)
    ');
    $stmtUnlock->execute([
        ':user_id'   => $userId,
        ':avatar_id' => (int)$avatarRow['id'],
    ]);

    return $stmtUnlock->rowCount() > 0;
}

/**
 * 現在有効な XPブースト倍率を返す（無ければ 1.0）。
 */
function progressActiveBoostMultiplier(PDO $pdo, int $userId): float
{
    $stmt = $pdo->prepare("
        SELECT uie.effect_params
        FROM user_item_effects uie
        INNER JOIN items i ON i.id = uie.item_id
        WHERE uie.user_id = :user_id
          AND i.effect_type = 'xp_boost'
          AND uie.spot_id IS NULL
          AND uie.expires_at > NOW()
        ORDER BY uie.expires_at DESC, uie.id DESC
        LIMIT 1
    ");
    $stmt->execute([':user_id' => $userId]);
    $row = $stmt->fetch();
    if (!$row) {
        return 1.0;
    }

    $rawParams = $row['effect_params'] ?? null;
    if (is_string($rawParams) && $rawParams !== '') {
        $decoded = json_decode($rawParams, true);
        if (is_array($decoded) && isset($decoded['multiplier']) && is_numeric($decoded['multiplier'])) {
            $multiplier = (float)$decoded['multiplier'];
            if ($multiplier > 0.0) {
                return $multiplier;
            }
        }
    }

    return 1.5;
}

/**
 * レベルアップ範囲（$oldLevel+1 .. $newLevel）の報酬と衣装解放を付与する。
 *
 * @return array{coins: int, items: array<string, int>, avatars: array<int, string>}
 */
function progressApplyLevelUps(PDO $pdo, int $userId, int $oldLevel, int $newLevel): array
{
    if ($newLevel <= $oldLevel) {
        return [
            'coins'   => 0,
            'items'   => [],
            'avatars' => [],
        ];
    }

    $coins = 0;
    $items = [];

    for ($lvl = $oldLevel + 1; $lvl <= $newLevel; $lvl++) {
        progressGrantCoins($pdo, $userId, 50, 'level_reward', $lvl);
        $coins += 50;

        $hintAdded = progressGrantItem($pdo, $userId, 'hint_ticket', 1, 'level_reward', $lvl);
        if ($hintAdded > 0) {
            $items['hint_ticket'] = ($items['hint_ticket'] ?? 0) + $hintAdded;
        }

        if ($lvl >= 3 && ($lvl % 2 === 1)) {
            $rangeAdded = progressGrantItem($pdo, $userId, 'range_ticket', 1, 'level_reward', $lvl);
            if ($rangeAdded > 0) {
                $items['range_ticket'] = ($items['range_ticket'] ?? 0) + $rangeAdded;
            }
        }

        if ($lvl % 5 === 0) {
            $boostAdded = progressGrantItem($pdo, $userId, 'xp_boost', 1, 'level_reward', $lvl);
            if ($boostAdded > 0) {
                $items['xp_boost'] = ($items['xp_boost'] ?? 0) + $boostAdded;
            }
        }
    }

    $avatars = [];
    $stmtAvatars = $pdo->prepare("
        SELECT code
        FROM avatars
        WHERE unlock_type = 'level'
          AND unlock_value > :old_level
          AND unlock_value <= :new_level
        ORDER BY unlock_value ASC, id ASC
    ");
    $stmtAvatars->execute([
        ':old_level' => $oldLevel,
        ':new_level' => $newLevel,
    ]);
    foreach ($stmtAvatars->fetchAll() as $avatarRow) {
        $code = (string)$avatarRow['code'];
        if ($code !== '' && progressUnlockAvatar($pdo, $userId, $code)) {
            $avatars[] = $code;
        }
    }

    return [
        'coins'   => $coins,
        'items'   => $items,
        'avatars' => $avatars,
    ];
}

/**
 * user_badges 件数に応じた実績衣装の解放を確認し、新規解放された code 一覧を返す。
 *
 * @return array<int, string>
 */
function progressCheckBadgeAvatars(PDO $pdo, int $userId): array
{
    $stmtCount = $pdo->prepare('SELECT COUNT(*) FROM user_badges WHERE user_id = :user_id');
    $stmtCount->execute([':user_id' => $userId]);
    $badgeCount = (int)$stmtCount->fetchColumn();

    if ($badgeCount <= 0) {
        return [];
    }

    $stmtAvatars = $pdo->prepare("
        SELECT code
        FROM avatars
        WHERE unlock_type = 'badge_count'
          AND unlock_value <= :badge_count
        ORDER BY unlock_value ASC, id ASC
    ");
    $stmtAvatars->execute([':badge_count' => $badgeCount]);

    $unlocked = [];
    foreach ($stmtAvatars->fetchAll() as $avatarRow) {
        $code = (string)$avatarRow['code'];
        if ($code !== '' && progressUnlockAvatar($pdo, $userId, $code)) {
            $unlocked[] = $code;
        }
    }

    return $unlocked;
}

/**
 * アイテムコード一覧に対応する表示名マップを返す。
 *
 * @param array<int, string> $codes
 * @return array<string, string>
 */
function progressGetItemNameMap(PDO $pdo, array $codes): array
{
    if (empty($codes)) {
        return [];
    }

    $uniqueCodes = array_values(array_unique($codes));
    $placeholders = implode(',', array_fill(0, count($uniqueCodes), '?'));
    $stmt = $pdo->prepare("SELECT code, name FROM items WHERE code IN ({$placeholders})");
    $stmt->execute($uniqueCodes);

    $map = [];
    foreach ($stmt->fetchAll() as $row) {
        $map[(string)$row['code']] = (string)$row['name'];
    }

    return $map;
}

/**
 * profile_summary / mypage_progress 共通の進捗サマリー配列を組み立てる。
 *
 * @return array{xp_total: int, level: int, level_xp_base: int, next_level_xp: ?int, xp_to_next: ?int, coin_balance: int}
 */
function progressBuildSummary(PDO $pdo, int $userId): array
{
    $row = progressEnsure($pdo, $userId);
    $maxLevel = progressMaxLevel($pdo);

    $xpTotal = (int)$row['xp_total'];
    $level = max(1, progressCappedLevel($pdo, $xpTotal));
    $levelXpBase = progressXpForLevel($level);

    if ($level >= $maxLevel) {
        $nextLevelXp = null;
        $xpToNext = null;
    } else {
        $nextLevelXp = progressXpForLevel($level + 1);
        $xpToNext = max(0, $nextLevelXp - $xpTotal);
    }

    return [
        'xp_total'      => $xpTotal,
        'level'         => $level,
        'level_xp_base' => $levelXpBase,
        'next_level_xp' => $nextLevelXp,
        'xp_to_next'    => $xpToNext,
        'coin_balance'  => (int)$row['coin_balance'],
    ];
}

/**
 * 現在有効なアイテム効果（expires_at > NOW()）を1件取得する。
 *
 * @return array{id: int, item_id: int, spot_id: ?int, effect_params: array<string, mixed>, started_at: string, expires_at: string, quiz_started_at: ?string}|null
 */
function progressGetActiveEffect(PDO $pdo, int $userId, string $effectType, ?int $spotId): ?array
{
    $sql = '
        SELECT
            uie.id,
            uie.item_id,
            uie.spot_id,
            uie.effect_params,
            uie.started_at,
            uie.expires_at,
            uie.quiz_started_at
        FROM user_item_effects uie
        INNER JOIN items i ON i.id = uie.item_id
        WHERE uie.user_id = :user_id
          AND i.effect_type = :effect_type
          AND uie.expires_at > NOW()
    ';

    $params = [
        ':user_id'     => $userId,
        ':effect_type' => $effectType,
    ];

    if ($spotId !== null) {
        $sql .= ' AND uie.spot_id = :spot_id';
        $params[':spot_id'] = $spotId;
    } else {
        $sql .= ' AND uie.spot_id IS NULL';
    }

    $sql .= ' ORDER BY uie.expires_at DESC, uie.id DESC LIMIT 1';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }

    $effectParams = [];
    if (is_string($row['effect_params'] ?? null) && $row['effect_params'] !== '') {
        $decoded = json_decode($row['effect_params'], true);
        if (is_array($decoded)) {
            $effectParams = $decoded;
        }
    }

    return [
        'id'              => (int)$row['id'],
        'item_id'         => (int)$row['item_id'],
        'spot_id'         => $row['spot_id'] !== null ? (int)$row['spot_id'] : null,
        'effect_params'   => $effectParams,
        'started_at'      => (string)$row['started_at'],
        'expires_at'      => (string)$row['expires_at'],
        'quiz_started_at' => $row['quiz_started_at'] !== null ? (string)$row['quiz_started_at'] : null,
    ];
}

/**
 * クイズ開始時点スナップショットとして有効なアイテム効果を1件取得する。
 *
 * @return array{id: int, item_id: int, spot_id: ?int, effect_params: array<string, mixed>, started_at: string, expires_at: string, quiz_started_at: ?string}|null
 */
function progressGetSnapshotEffect(PDO $pdo, int $userId, string $effectType, ?int $spotId): ?array
{
    $sql = '
        SELECT
            uie.id,
            uie.item_id,
            uie.spot_id,
            uie.effect_params,
            uie.started_at,
            uie.expires_at,
            uie.quiz_started_at
        FROM user_item_effects uie
        INNER JOIN items i ON i.id = uie.item_id
        WHERE uie.user_id = :user_id
          AND i.effect_type = :effect_type
          AND uie.quiz_started_at IS NOT NULL
          AND uie.quiz_started_at >= NOW() - INTERVAL 60 MINUTE
          AND uie.started_at <= uie.quiz_started_at
          AND uie.expires_at > uie.quiz_started_at
    ';

    $params = [
        ':user_id'     => $userId,
        ':effect_type' => $effectType,
    ];

    if ($spotId !== null) {
        $sql .= ' AND uie.spot_id = :spot_id';
        $params[':spot_id'] = $spotId;
    } else {
        $sql .= ' AND uie.spot_id IS NULL';
    }

    $sql .= ' ORDER BY uie.quiz_started_at DESC, uie.id DESC LIMIT 1';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }

    $effectParams = [];
    if (is_string($row['effect_params'] ?? null) && $row['effect_params'] !== '') {
        $decoded = json_decode($row['effect_params'], true);
        if (is_array($decoded)) {
            $effectParams = $decoded;
        }
    }

    return [
        'id'              => (int)$row['id'],
        'item_id'         => (int)$row['item_id'],
        'spot_id'         => $row['spot_id'] !== null ? (int)$row['spot_id'] : null,
        'effect_params'   => $effectParams,
        'started_at'      => (string)$row['started_at'],
        'expires_at'      => (string)$row['expires_at'],
        'quiz_started_at' => $row['quiz_started_at'] !== null ? (string)$row['quiz_started_at'] : null,
    ];
}

/**
 * クイズ解答送信時の有効距離半径をスナップショット優先で解決する（peek効果は参照しない）。
 *
 * @return array{radius_m: float, effect_id: ?int, via_snapshot: bool}
 */
function progressResolveRadiusForSubmit(PDO $pdo, int $userId, int $spotId, float $baseRadius): array
{
    $snapshot = progressGetSnapshotEffect($pdo, $userId, 'radius_expand', $spotId);
    if ($snapshot !== null) {
        $params = $snapshot['effect_params'];
        $radiusM = (isset($params['radius_m']) && is_numeric($params['radius_m']) && (float)$params['radius_m'] > 0.0)
            ? (float)$params['radius_m']
            : 200.0;

        return [
            'radius_m'     => $radiusM,
            'effect_id'    => (int)$snapshot['id'],
            'via_snapshot' => true,
        ];
    }

    $active = progressGetActiveEffect($pdo, $userId, 'radius_expand', $spotId);
    if ($active !== null) {
        $params = $active['effect_params'];
        $radiusM = (isset($params['radius_m']) && is_numeric($params['radius_m']) && (float)$params['radius_m'] > 0.0)
            ? (float)$params['radius_m']
            : 200.0;

        return [
            'radius_m'     => $radiusM,
            'effect_id'    => (int)$active['id'],
            'via_snapshot' => false,
        ];
    }

    return [
        'radius_m'     => $baseRadius,
        'effect_id'    => null,
        'via_snapshot' => false,
    ];
}

/**
 * クイズ解答送信時に使用された効果行へ監査タイムスタンプを記録する。
 */
function progressMarkEffectUsedForSubmit(PDO $pdo, int $effectId, bool $viaSnapshot): void
{
    if ($viaSnapshot) {
        $stmt = $pdo->prepare('UPDATE user_item_effects SET bound_submit_at = NOW() WHERE id = :id');
    } else {
        $stmt = $pdo->prepare('UPDATE user_item_effects SET consumed_submit_at = NOW() WHERE id = :id');
    }
    $stmt->execute([':id' => $effectId]);
}

/**
 * クイズ解答送信時のXPブースト倍率をスナップショット優先で返す（無ければ通常有効効果）。
 */
function progressBoostMultiplierForSubmit(PDO $pdo, int $userId): float
{
    $snapshot = progressGetSnapshotEffect($pdo, $userId, 'xp_boost', null);
    if ($snapshot !== null) {
        $params = $snapshot['effect_params'];
        if (isset($params['multiplier']) && is_numeric($params['multiplier']) && (float)$params['multiplier'] > 0.0) {
            return (float)$params['multiplier'];
        }
        return 1.5;
    }

    return progressActiveBoostMultiplier($pdo, $userId);
}
