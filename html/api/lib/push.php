<?php
declare(strict_types=1);

interface PushSender
{
    /**
     * @param array<int,array> $messages
     * @return array<int,array{ok:bool,ticket_id:?string,error:?string,error_code:?string}> 入力順
     */
    public function send(array $messages): array;
}

final class ExpoPushSender implements PushSender
{
    public function send(array $messages): array
    {
        $results = [];
        foreach (array_chunk($messages, 100) as $chunk) {
            $tickets = $this->request($chunk);
            foreach ($chunk as $index => $message) {
                $ticket = $tickets[$index] ?? null;
                if (($ticket['status'] ?? null) === 'ok') {
                    $results[] = [
                        'ok' => true, 'ticket_id' => $ticket['id'] ?? null,
                        'error' => null, 'error_code' => null,
                    ];
                } elseif (($ticket['status'] ?? null) === 'error') {
                    $results[] = [
                        'ok' => false, 'ticket_id' => null,
                        'error' => $ticket['message'] ?? null,
                        'error_code' => $ticket['details']['error'] ?? null,
                    ];
                } else {
                    $results[] = [
                        'ok' => false, 'ticket_id' => null,
                        'error' => 'expo request failed', 'error_code' => 'HttpError',
                    ];
                }
            }
        }
        return $results;
    }

    private function request(array $chunk): array
    {
        $body = json_encode($chunk, JSON_UNESCAPED_UNICODE);
        if ($body === false) {
            return [];
        }
        $ch = curl_init('https://exp.host/--/api/v2/push/send');
        if ($ch === false) {
            return [];
        }
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => ['Accept: application/json', 'Content-Type: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
        ]);
        $response = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($response === false || $status < 200 || $status >= 300) {
            return [];
        }
        $decoded = json_decode($response, true);
        return is_array($decoded['data'] ?? null) ? $decoded['data'] : [];
    }
}

function pushDispatchCampaign(PDO $pdo, PushSender $sender, array $campaign): array
{
    $stmt = $pdo->prepare('SELECT user_id, token FROM push_tokens WHERE is_active = 1 ORDER BY id');
    $stmt->execute();
    $recipients = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $id = (int)$campaign['id'];
    $data = json_decode((string)($campaign['data_json'] ?? ''), true);
    if (!is_array($data)) {
        $data = [];
    }
    $data['campaign_id'] = $id;
    if (isset($campaign['announcement_id'])) {
        $data['announcement_id'] = (int)$campaign['announcement_id'];
    }

    $messages = [];
    foreach ($recipients as $recipient) {
        $messages[] = [
            'to' => $recipient['token'],
            'title' => $campaign['title'],
            'body' => $campaign['body'],
            'sound' => 'default',
            'data' => $data,
        ];
    }
    $results = $sender->send($messages);
    $insert = $pdo->prepare('
        INSERT INTO push_deliveries (campaign_id, user_id, token, status, error)
        VALUES (?, ?, ?, ?, ?)
    ');
    $disable = $pdo->prepare('UPDATE push_tokens SET is_active = 0 WHERE token = ?');
    $success = 0;
    foreach ($recipients as $index => $recipient) {
        $result = $results[$index];
        $insert->execute([
            $id, $recipient['user_id'], $recipient['token'],
            $result['ok'] ? 'sent' : 'failed',
            isset($result['error']) ? mb_substr($result['error'], 0, 255, 'UTF-8') : null,
        ]);
        if ($result['ok']) {
            $success++;
        }
        if ($result['error_code'] === 'DeviceNotRegistered') {
            $disable->execute([$recipient['token']]);
        }
    }
    $target = count($recipients);
    return ['target' => $target, 'success' => $success, 'failure' => $target - $success];
}
