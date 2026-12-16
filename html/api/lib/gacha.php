<?php
declare(strict_types=1);

/**
 * ガチャの排出カタログ定義（draw.php / rates.php 共通の正本）。
 *
 * 2D 全身＋部位スロット制への移行に伴い、アバター系の排出対象は
 * 「部位アイテム（avatar_parts）」として管理する。
 * 排出対象・重み・個数はここに一元化しており、排出先は code で参照し、
 * 付与と gacha_logs への記録は各マスタの ID で行う。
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
        ['type' => 'avatar_part', 'code' => 'hair_starlong',   'weight' => 300,  'quantity' => 1, 'fallback_name' => '星空のロング'],
        ['type' => 'avatar_part', 'code' => 'hat_festival',    'weight' => 400,  'quantity' => 1, 'fallback_name' => '祭りの鉢巻'],
        ['type' => 'avatar_part', 'code' => 'hat_snow',        'weight' => 400,  'quantity' => 1, 'fallback_name' => '雪国のニット帽'],
        ['type' => 'avatar_part', 'code' => 'acc_starmuffler', 'weight' => 400,  'quantity' => 1, 'fallback_name' => '星空のマフラー'],
        ['type' => 'item',        'code' => 'range_ticket',    'weight' => 2000, 'quantity' => 1, 'fallback_name' => '範囲拡大チケット'],
        ['type' => 'item',        'code' => 'xp_boost',        'weight' => 1500, 'quantity' => 1, 'fallback_name' => 'XPブースト'],
        ['type' => 'item',        'code' => 'hint_ticket',     'weight' => 2500, 'quantity' => 2, 'fallback_name' => 'ヒントチケット'],
        ['type' => 'item',        'code' => 'peek_ticket',     'weight' => 2500, 'quantity' => 2, 'fallback_name' => 'おためしチケット'],
    ];
}
