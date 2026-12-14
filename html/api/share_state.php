<?php
declare(strict_types=1);

/*
 * 教室ダッシュボード用「画面共有の状態」API。
 * 共有する側のページ（share.html）が共有の開始・継続（ハートビート）・終了を POST し、
 * ダッシュボード（dashboard.html）が GET で読み取って表示を自動切り替えする。
 * 状態はコンテナ内の一時ディレクトリのファイルに保持する。
 * （Webルートはbindマウントされたリポジトリで、Webサーバーユーザーから
 * 　書き込めないため。状態は短時間で失効する性質のものなので、
 * 　コンテナ再作成で消えても問題ない。）
 * ハートビートが SHARE_STATE_TTL 秒途絶えたら、共有は終了したものとして扱う。
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const SHARE_STATE_KEY = 'tryth-share-8k2m';
const SHARE_STATE_TTL = 12;

$stateFile = sys_get_temp_dir() . '/tryth_share_state.json';

function loadShareState(string $file): array
{
    if (!is_file($file)) {
        return ['active' => false, 'name' => '', 'session' => '', 'updated_at' => 0];
    }
    $raw = file_get_contents($file);
    $data = is_string($raw) ? json_decode($raw, true) : null;
    if (!is_array($data)) {
        return ['active' => false, 'name' => '', 'session' => '', 'updated_at' => 0];
    }
    return [
        'active' => (bool)($data['active'] ?? false),
        'name' => (string)($data['name'] ?? ''),
        'session' => (string)($data['session'] ?? ''),
        'updated_at' => (int)($data['updated_at'] ?? 0),
    ];
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($input) || ($input['key'] ?? '') !== SHARE_STATE_KEY) {
        http_response_code(403);
        echo json_encode(['status' => 'error', 'message' => 'invalid key'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $name = trim((string)($input['name'] ?? ''));
    $name = function_exists('mb_substr') ? mb_substr($name, 0, 30) : substr($name, 0, 30);
    // 共有セッションの識別子。ダッシュボードが「新しい共有」と
    // 「終了した共有の残存状態」を見分けるために使う。
    $session = preg_replace('/[^A-Za-z0-9_\-]/', '', (string)($input['session'] ?? ''));
    $session = substr((string)$session, 0, 64);
    $state = [
        'active' => (bool)($input['active'] ?? false),
        'name' => $name,
        'session' => $session,
        'updated_at' => time(),
    ];
    $written = file_put_contents($stateFile, json_encode($state, JSON_UNESCAPED_UNICODE), LOCK_EX);
    if ($written === false) {
        // 書き込み失敗を成功と偽らない（権限エラーで無言失敗した前例があるため）
        http_response_code(500);
        echo json_encode(['status' => 'error', 'message' => 'state write failed'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    echo json_encode(['status' => 'ok', 'active' => $state['active']], JSON_UNESCAPED_UNICODE);
    exit;
}

$state = loadShareState($stateFile);
$active = $state['active'] && (time() - $state['updated_at'] <= SHARE_STATE_TTL);
echo json_encode([
    'status' => 'ok',
    'active' => $active,
    'name' => $active ? $state['name'] : '',
    // 終了後も最後のセッションIDは返す（ダッシュボードが
    // 「そのセッションは終わった」と記録できるようにするため）
    'session' => $state['session'],
    'updated_at' => $state['updated_at'],
], JSON_UNESCAPED_UNICODE);
