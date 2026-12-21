<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function footprintError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function footprintNumber($value): bool
{
    return (is_int($value) || is_float($value)) && is_finite($value);
}

function validFootprintSegment($segment): bool
{
    if (!is_object($segment) || !is_array($segment->points ?? null) ||
        !is_array($segment->timestamps ?? null)) {
        return false;
    }
    $count = count($segment->points);
    $hasRadiuses = property_exists($segment, 'radiuses');
    if ($count < 2 || $count > 500 || count($segment->timestamps) !== $count ||
        ($hasRadiuses && (!is_array($segment->radiuses) || count($segment->radiuses) !== $count))) {
        return false;
    }

    foreach ($segment->points as $i => $point) {
        if (!is_array($point) || count($point) !== 2 ||
            !footprintNumber($point[0]) || $point[0] < 122 || $point[0] > 154 ||
            !footprintNumber($point[1]) || $point[1] < 20 || $point[1] > 46) {
            return false;
        }
        $timestamp = $segment->timestamps[$i];
        if (!footprintNumber($timestamp) || ($i > 0 && $timestamp <= $segment->timestamps[$i - 1])) {
            return false;
        }
        if ($hasRadiuses) {
            $radius = $segment->radiuses[$i];
            if (!footprintNumber($radius) || $radius < 1 || $radius > 100) {
                return false;
            }
        }
    }
    return true;
}

function matchFootprintSegment(string $base, object $segment): array
{
    $points = array_map(static fn(array $point): string => implode(',', $point), $segment->points);
    $url = $base . '/match/v1/foot/' . implode(';', $points)
        . '?timestamps=' . implode(';', array_map('rawurlencode', array_map('strval', $segment->timestamps)));
    if (isset($segment->radiuses)) {
        $url .= '&radiuses=' . implode(';', $segment->radiuses);
    }
    $url .= '&geometries=geojson&overview=full&gaps=split&tidy=true';

    $curl = curl_init($url);
    if (!$curl || !curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 2,
        CURLOPT_TIMEOUT => 10,
    ])) {
        throw new RuntimeException();
    }
    $response = curl_exec($curl);
    if (!is_string($response)) {
        throw new RuntimeException();
    }
    $data = json_decode($response, false, 512, JSON_THROW_ON_ERROR);
    if (($data->code ?? null) !== 'Ok' || empty($data->matchings)) {
        return ['status' => 'unmatched'];
    }

    if (!is_array($data->matchings)) {
        throw new RuntimeException();
    }
    $geometry = [];
    foreach ($data->matchings as $matching) {
        $coordinates = $matching->geometry->coordinates ?? null;
        if (!is_array($coordinates) || !$coordinates) {
            throw new RuntimeException();
        }
        foreach ($coordinates as $i => $point) {
            if (!is_array($point) || count($point) !== 2 ||
                !footprintNumber($point[0]) || !footprintNumber($point[1])) {
                throw new RuntimeException();
            }
            if ($i === 0 && $geometry && end($geometry) == $point) {
                continue;
            }
            $geometry[] = $point;
        }
    }
    return ['status' => 'matched', 'geometry' => $geometry];
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    footprintError(405, 'method not allowed');
}

try {
    require_once __DIR__ . '/lib/bootstrap.php';
    startApiSession();

    $userId = null;
    foreach ([
        $_SESSION['user']['id'] ?? null,
        $_SESSION['user_id'] ?? null,
        $_SESSION['id'] ?? null,
    ] as $candidateUserId) {
        if (is_numeric($candidateUserId) && (int)$candidateUserId > 0) {
            $userId = (int)$candidateUserId;
            break;
        }
    }
    if ($userId === null) {
        footprintError(401, 'login required');
    }

    session_write_close();
    $body = json_decode((string)file_get_contents('php://input'));
    if (!is_object($body) || !is_array($body->segments ?? null) ||
        count($body->segments) < 1 || count($body->segments) > 10) {
        footprintError(400, 'invalid payload');
    }
    foreach ($body->segments as $segment) {
        if (!validFootprintSegment($segment)) {
            footprintError(400, 'invalid payload');
        }
    }

    $base = rtrim(envValue('FOOTPRINT_OSRM_BASE', 'http://osrm:5000'), '/');
    $results = [];
    try {
        foreach ($body->segments as $segment) {
            $results[] = matchFootprintSegment($base, $segment);
        }
    } catch (Throwable $e) {
        error_log('[footprint_match] osrm request failed');
        footprintError(502, 'osrm request failed');
    }

    echo json_encode([
        'status' => 'ok',
        'results' => $results,
    ], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    error_log('[footprint_match] failed to match footprints');
    footprintError(500, 'failed to match footprints');
}
