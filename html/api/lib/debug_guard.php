<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/progress.php';

/**
 * ステージング専用デバッグモードの共通ガード。
 *
 * 多層防御:
 *  1. ホスト名ガード（既存の debug_badges.php / debug_reset.php と同じ許可リスト）。
 *     本番ホストでは全ての判定が false になり、デバッグ機能は一切働かない。
 *  2. 本番コンテナでは API ファイル自体が compose.prod.yaml の 404 スタブに
 *     置き換わる（このファイルはライブラリのためスタブ対象外だが、単体では何も実行しない）。
 *  3. debug_users テーブルが存在しない環境（本番 DB 等）では DB 参照が例外となり、
 *     fail-closed で「未登録」として扱う。
 */

/**
 * ステージングとみなすホスト名（ポート番号は除いて比較する）。
 *
 * @return string[]
 */
function debugStagingHosts(): array
{
    return ['stage-map-riddle.zyuuuukak1n.dev', 'localhost', '127.0.0.1'];
}

function debugIsStagingHost(): bool
{
    $rawHost = strtolower(trim((string)($_SERVER['HTTP_HOST'] ?? '')));
    $host = preg_replace('/:\d+$/', '', $rawHost) ?? '';
    return in_array($host, debugStagingHosts(), true);
}

/**
 * 存在を匂わせない 404 を返して終了する（既存デバッグ API と同じ作法）。
 */
function debugNotFound(): void
{
    http_response_code(404);
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode(['status' => 'error', 'message' => 'not found'], JSON_UNESCAPED_UNICODE);
    exit;
}

function debugRequireStagingHost(): void
{
    if (!debugIsStagingHost()) {
        debugNotFound();
    }
}

/**
 * debug_users に入室記録があるか。テーブル未作成の環境では false（fail-closed）。
 */
function debugIsRegistered(PDO $pdo, int $userId): bool
{
    try {
        $stmt = $pdo->prepare('SELECT 1 FROM debug_users WHERE user_id = :user_id LIMIT 1');
        $stmt->execute([':user_id' => $userId]);
        return $stmt->fetchColumn() !== false;
    } catch (Throwable $e) {
        return false;
    }
}

/**
 * デバッグモードが現在 ON か（ステージング＋入室記録＋セッション ON＋同一アカウント）。
 */
function debugIsOn(PDO $pdo, int $userId): bool
{
    if (!debugIsStagingHost()) {
        return false;
    }
    if (($_SESSION['debug_mode_on'] ?? false) !== true) {
        return false;
    }
    if ((int)($_SESSION['debug_mode_user_id'] ?? 0) !== $userId) {
        return false;
    }
    return debugIsRegistered($pdo, $userId);
}

/**
 * 監査ログに記録する。記録に失敗しても本処理は止めない（ただし error_log には残す）。
 */
function debugAudit(PDO $pdo, int $userId, string $action, ?string $target, ?array $detail): void
{
    try {
        $stmt = $pdo->prepare('
            INSERT INTO debug_audit_log (user_id, action, target, detail)
            VALUES (:user_id, :action, :target, :detail)
        ');
        $stmt->execute([
            ':user_id' => $userId,
            ':action'   => $action,
            ':target'   => $target,
            ':detail'   => $detail === null ? null : json_encode($detail, JSON_UNESCAPED_UNICODE),
        ]);
    } catch (Throwable $e) {
        error_log('debug_audit failed: ' . $e->getMessage());
    }
}

/**
 * チーム共有パスワードのハッシュ（環境変数 DEBUG_MODE_PASSWORD_HASH）。
 * 未設定なら空文字を返し、呼び出し側は入室不可（fail-closed）とする。
 * ハッシュは password_hash() で生成した値を想定する。
 */
function debugPasswordHash(): string
{
    return trim(envValue('DEBUG_MODE_PASSWORD_HASH', ''));
}

/**
 * デバッグ API 共通の起動処理。
 * ステージング判定→セッション開始→ログイン必須までを行い、[PDO, userId] を返す。
 *
 * @return array{0: PDO, 1: int}
 */
function debugEndpointBoot(): array
{
    debugRequireStagingHost();

    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
    }

    require_once __DIR__ . '/../config/db.php';
    $pdo = getDbConnection();

    $userId = progressResolveSessionUserId($pdo);
    if ($userId === null) {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'ログインが必要です'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    return [$pdo, $userId];
}

/**
 * 入室記録があることだけを必須とする（toggle 用）。
 */
function debugRequireRegistered(PDO $pdo, int $userId): void
{
    if (!debugIsRegistered($pdo, $userId)) {
        http_response_code(403);
        echo json_encode(['status' => 'error', 'message' => 'デバッグモードの入室記録がありません'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

/**
 * 入室記録＋現在 ON を必須とする（実際のデバッグ操作用）。
 */
function debugRequireOn(PDO $pdo, int $userId): void
{
    debugRequireRegistered($pdo, $userId);
    if (!debugIsOn($pdo, $userId)) {
        http_response_code(403);
        echo json_encode(['status' => 'error', 'message' => 'デバッグモードがOFFです'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

/**
 * JSON リクエストボディを連想配列で返す（不正なら空配列）。
 */
function debugJsonBody(): array
{
    $raw = file_get_contents('php://input');
    $decoded = json_decode($raw !== false ? $raw : '', true);
    return is_array($decoded) ? $decoded : [];
}
