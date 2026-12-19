<?php
declare(strict_types=1);

/**
 * スポットの削除（ステージング専用・デバッグ ON 必須）。
 * 確認用のスポット名がサーバー側で完全一致（===）した場合のみ削除する。
 * スポット本体・要検討フラグ・スポットに紐づく各テーブルの行を 1 トランザクションで削除し、
 * 削除前に数えた件数（linked_counts）を監査ログ（spot_delete）とレスポンスに残す。
 */

require_once __DIR__ . '/../lib/debug_guard.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    debugNotFound();
}

[$pdo, $userId] = debugEndpointBoot();
debugRequireOn($pdo, $userId);

function spotDeleteFail(string $message, int $httpStatus = 400): void
{
    http_response_code($httpStatus);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * 現在の DB に存在するテーブルか（旧環境で未作成のテーブルは対象外にする）。
 */
function spotDeleteTableExists(PDO $pdo, string $table): bool
{
    $stmt = $pdo->prepare('
        SELECT COUNT(*) FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_name = :t
    ');
    $stmt->execute([':t' => $table]);
    return (int)$stmt->fetchColumn() > 0;
}

/**
 * spots を参照するテーブルの定義（スキーマ調査結果）。
 *  - FK(ON DELETE CASCADE): quizzes / user_badges / spot_first_clears / spot_wiki_enrichments
 *    （quiz_logs は quizzes 経由で CASCADE）
 *  - FK なし: xp_events.ref_spot_id / user_item_effects.spot_id / user_quiz_scores.spot_id /
 *    badge.id / spot_review_flags.spot_id
 * テーブル名・カラム名は固定値のみ（外部入力は含めない）。
 * 'quiz_logs' は quizzes 削除より前に明示削除する。
 *
 * @return array<string, array{table: string, count: string, delete: string}>
 */
function spotDeleteTargets(): array
{
    $simple = static fn (string $table, string $column): array => [
        'table'  => $table,
        'count'  => "SELECT COUNT(*) FROM {$table} WHERE {$column} = :id",
        'delete' => "DELETE FROM {$table} WHERE {$column} = :id",
    ];

    return [
        'quiz_logs' => [
            'table'  => 'quiz_logs',
            'count'  => 'SELECT COUNT(*) FROM quiz_logs ql JOIN quizzes q ON q.id = ql.quiz_id WHERE q.spot_id = :id',
            'delete' => 'DELETE ql FROM quiz_logs ql JOIN quizzes q ON q.id = ql.quiz_id WHERE q.spot_id = :id',
        ],
        'quizzes'               => $simple('quizzes', 'spot_id'),
        'user_badges'           => $simple('user_badges', 'spot_id'),
        'spot_first_clears'     => $simple('spot_first_clears', 'spot_id'),
        'spot_wiki_enrichments' => $simple('spot_wiki_enrichments', 'spot_id'),
        'user_quiz_scores'      => $simple('user_quiz_scores', 'spot_id'),
        'xp_events'             => $simple('xp_events', 'ref_spot_id'),
        'user_item_effects'     => $simple('user_item_effects', 'spot_id'),
        'badge'                 => $simple('badge', 'id'),
        'spot_review_flags'     => $simple('spot_review_flags', 'spot_id'),
    ];
}

// --- 入力検証 ---
$body = debugJsonBody();

$rawSpotId = $body['spot_id'] ?? null;
$spotId = null;
if (is_int($rawSpotId)) {
    $spotId = $rawSpotId;
} elseif (is_string($rawSpotId) && ctype_digit(trim($rawSpotId))) {
    $spotId = (int)trim($rawSpotId);
}
if ($spotId === null || $spotId <= 0) {
    spotDeleteFail('spot_id が不正です');
}

if (!isset($body['name']) || !is_string($body['name']) || $body['name'] === '') {
    spotDeleteFail('確認用のスポット名を指定してください');
}
$confirmName = $body['name'];

// --- 削除 ---
$detail = null;
$linkedCounts = [];
try {
    $pdo->beginTransaction();

    $stmtSpot = $pdo->prepare('SELECT id, name, latitude, longitude FROM spots WHERE id = :id LIMIT 1 FOR UPDATE');
    $stmtSpot->execute([':id' => $spotId]);
    $spot = $stmtSpot->fetch();
    if (!is_array($spot)) {
        $pdo->rollBack();
        spotDeleteFail('スポットが見つかりません', 404);
    }
    if ((string)$spot['name'] !== $confirmName) {
        $pdo->rollBack();
        spotDeleteFail('スポット名が一致しません。削除を中止しました');
    }

    // 削除前に紐づき件数を取得
    $targets = [];
    foreach (spotDeleteTargets() as $key => $def) {
        if (!spotDeleteTableExists($pdo, $def['table'])) {
            continue;
        }
        $stmtCount = $pdo->prepare($def['count']);
        $stmtCount->execute([':id' => $spotId]);
        $linkedCounts[$key] = (int)$stmtCount->fetchColumn();
        $targets[$key] = $def;
    }

    // 紐づき行 → スポット本体の順に削除
    foreach ($targets as $def) {
        $stmtDel = $pdo->prepare($def['delete']);
        $stmtDel->execute([':id' => $spotId]);
    }
    $stmtDelSpot = $pdo->prepare('DELETE FROM spots WHERE id = :id');
    $stmtDelSpot->execute([':id' => $spotId]);

    $pdo->commit();

    $detail = [
        'name'          => (string)$spot['name'],
        'latitude'      => (float)$spot['latitude'],
        'longitude'     => (float)$spot['longitude'],
        'linked_counts' => $linkedCounts,
    ];
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('debug/spot_delete.php error: ' . $e->getMessage());
    spotDeleteFail('スポットの削除に失敗しました', 500);
}

debugAudit($pdo, $userId, 'spot_delete', 'spot:' . $spotId, $detail);

echo json_encode([
    'status'        => 'ok',
    'spot_id'       => $spotId,
    'linked_counts' => $linkedCounts,
], JSON_UNESCAPED_UNICODE);
