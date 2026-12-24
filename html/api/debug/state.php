<?php
declare(strict_types=1);

/**
 * 自分のデバッグ状態と所持・進捗サマリを返す（ステージング専用・ログイン必須）。
 * 未記録アカウントには registered=false だけを返し、詳細データは出さない。
 * デバッグパネルと情報オーバーレイの表示元データ。
 */

require_once __DIR__ . '/../lib/debug_guard.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    debugNotFound();
}

[$pdo, $userId] = debugEndpointBoot();

if (!debugIsRegistered($pdo, $userId)) {
    echo json_encode([
        'status'     => 'ok',
        'registered' => false,
        'on'         => false,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$on = debugIsOn($pdo, $userId);
$progress = progressEnsure($pdo, $userId);

// スタンプ（バッジ）所持一覧
$stmtBadges = $pdo->prepare('SELECT spot_id FROM user_badges WHERE user_id = :user_id ORDER BY spot_id');
$stmtBadges->execute([':user_id' => $userId]);
$badgeSpotIds = array_map('intval', $stmtBadges->fetchAll(PDO::FETCH_COLUMN));

// アイテム所持一覧
$stmtItems = $pdo->prepare('
    SELECT i.code, i.name, ui.quantity
    FROM user_items ui
    JOIN items i ON i.id = ui.item_id
    WHERE ui.user_id = :user_id
    ORDER BY i.code
');
$stmtItems->execute([':user_id' => $userId]);
$items = [];
foreach ($stmtItems->fetchAll() as $row) {
    $items[] = [
        'code'     => (string)$row['code'],
        'name'     => (string)$row['name'],
        'quantity' => (int)$row['quantity'],
    ];
}

// アバターパーツ所持数／総数
$stmtPartsOwned = $pdo->prepare('SELECT COUNT(*) FROM user_unlocked_parts WHERE user_id = :user_id');
$stmtPartsOwned->execute([':user_id' => $userId]);
$partsOwned = (int)$stmtPartsOwned->fetchColumn();
$partsTotal = (int)$pdo->query('SELECT COUNT(*) FROM avatar_parts')->fetchColumn();

// ユーザー基本情報
$stmtUser = $pdo->prepare('SELECT email, nickname, name FROM users WHERE id = :user_id LIMIT 1');
$stmtUser->execute([':user_id' => $userId]);
$userRow = $stmtUser->fetch() ?: [];

$stmtProviders = $pdo->prepare('SELECT provider FROM auth_identities WHERE user_id = :user_id ORDER BY provider');
$stmtProviders->execute([':user_id' => $userId]);
$providers = $stmtProviders->fetchAll(PDO::FETCH_COLUMN);

$mock = $_SESSION['debug_mock_location'] ?? null;

echo json_encode([
    'status'     => 'ok',
    'registered' => true,
    'on'         => $on,
    'user'       => [
        'id'       => $userId,
        'email'    => (string)($userRow['email'] ?? ''),
        'nickname' => $userRow['nickname'] ?? null,
        'name'     => $userRow['name'] ?? null,
        'providers' => $providers,
    ],
    'progress'   => [
        'xp_total'     => $progress['xp_total'],
        'level'        => $progress['level'],
        'coin_balance' => $progress['coin_balance'],
    ],
    'badges'     => [
        'count'    => count($badgeSpotIds),
        'spot_ids' => $badgeSpotIds,
    ],
    'items'      => $items,
    'parts'      => [
        'owned' => $partsOwned,
        'total' => $partsTotal,
    ],
    'mock_location' => is_array($mock) && isset($mock['lat'], $mock['lng'])
        ? ['lat' => (float)$mock['lat'], 'lng' => (float)$mock['lng']]
        : null,
    'server_time' => date('c'),
    'environment' => 'staging',
], JSON_UNESCAPED_UNICODE);
