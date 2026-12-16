<?php
declare(strict_types=1);

/**
 * ガチャの排出カタログ定義（draw.php / rates.php 共通の正本）。
 *
 * 2026-12-16 の仕様変更で、アバターは 2D 衣装方式から 3D 全身＋部位スロット制へ
 * 移行することになった。排出対象が「衣装（avatars）」から「部位アイテム」へ
 * 変わる際は、原則としてこのカタログ定義と draw.php の付与分岐の差し替えで
 * 対応できるよう、排出対象・重み・個数はここに一元化している。
 * 排出先は code で参照し、付与と gacha_logs への記録はマスタの ID で行う。
 */

const GACHA_COST_COIN = 100;
const GACHA_AVATAR_DUPLICATE_COIN = 50;
const GACHA_ITEM_OVERFLOW_UNIT_COIN = 10;

/**
 * 排出カタログ。weight は万分率（合計 10000 = 100%）。
 * rate_percent は weight / 100 で表示する。
 *
 * @return array<int, array{type: string, code: string, weight: int, quantity: int, fallback_name: string}>
 */
function gachaPrizeCatalog(): array
{
    return [
        ['type' => 'avatar', 'code' => 'gacha_star',     'weight' => 300,  'quantity' => 1, 'fallback_name' => '星空の装い'],
        ['type' => 'avatar', 'code' => 'gacha_festival', 'weight' => 600,  'quantity' => 1, 'fallback_name' => '祭りの装い'],
        ['type' => 'avatar', 'code' => 'gacha_snow',     'weight' => 600,  'quantity' => 1, 'fallback_name' => '雪国の装い'],
        ['type' => 'item',   'code' => 'range_ticket',   'weight' => 2000, 'quantity' => 1, 'fallback_name' => '範囲拡大チケット'],
        ['type' => 'item',   'code' => 'xp_boost',       'weight' => 1500, 'quantity' => 1, 'fallback_name' => 'XPブースト'],
        ['type' => 'item',   'code' => 'hint_ticket',    'weight' => 2500, 'quantity' => 2, 'fallback_name' => 'ヒントチケット'],
        ['type' => 'item',   'code' => 'peek_ticket',    'weight' => 2500, 'quantity' => 2, 'fallback_name' => 'おためしチケット'],
    ];
}
