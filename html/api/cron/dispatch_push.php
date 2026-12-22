<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function dispatchPushError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if (PHP_SAPI !== 'cli') {
    $expected = getenv('PUSH_CRON_TOKEN');
    $token = $_GET['token'] ?? '';
    if (!is_string($expected) || $expected === '' || !is_string($token) || !hash_equals($expected, $token)) {
        dispatchPushError(403, 'forbidden');
    }
}

try {
    require_once dirname(__DIR__) . '/config/db.php';
    require_once dirname(__DIR__) . '/lib/push.php';

    $pdo = getDbConnection();
    $due = $pdo->prepare("
        SELECT * FROM push_campaigns
        WHERE status = 'scheduled' AND send_at <= NOW()
        ORDER BY send_at ASC, id ASC LIMIT 20
    ");
    $due->execute();
    $campaigns = $due->fetchAll(PDO::FETCH_ASSOC);
    $claim = $pdo->prepare("
        UPDATE push_campaigns SET status = 'sending' WHERE id = ? AND status = 'scheduled'
    ");
    $sent = $pdo->prepare("
        UPDATE push_campaigns SET status = 'sent', sent_at = NOW(),
            target_count = ?, success_count = ?, failure_count = ?
        WHERE id = ?
    ");
    $failed = $pdo->prepare("UPDATE push_campaigns SET status = 'failed' WHERE id = ?");

    $sender = new ExpoPushSender();
    $results = [];
    $processed = 0;
    foreach ($campaigns as $campaign) {
        $id = (int)$campaign['id'];
        $claim->execute([$id]);
        if ($claim->rowCount() === 0) {
            continue;
        }
        $processed++;
        try {
            $counts = pushDispatchCampaign($pdo, $sender, $campaign);
            $sent->execute([$counts['target'], $counts['success'], $counts['failure'], $id]);
            $results[] = ['id' => $id] + $counts;
        } catch (Throwable $e) {
            error_log('[dispatch_push] campaign ' . $id . ': ' . $e->getMessage());
            $failed->execute([$id]);
        }
    }

    echo json_encode([
        'status' => 'ok',
        'processed' => $processed,
        'results' => $results,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('[dispatch_push] ' . $e->getMessage());
    dispatchPushError(500, 'internal server error');
}
