<?php
declare(strict_types=1);

function calculateDistanceMeters(float $lat1, float $lng1, float $lat2, float $lng2): float {
    $earthRadiusM = 6371000.0;
    $dLat = deg2rad($lat2 - $lat1);
    $dLng = deg2rad($lng2 - $lng1);
    $a = sin($dLat / 2) ** 2
        + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
    return $earthRadiusM * 2 * asin(min(1.0, sqrt($a)));
}
