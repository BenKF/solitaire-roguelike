import { BALANCE } from './balance';
import type { IconName } from './icons';
import type { Card, CardModifier } from './types';
import { makePackCard, SERVICE_MODIFIERS } from './cards';
import { RELICS, type Relic } from './relics';
import type { Rng } from './rng';
import { nextInt, pick } from './rng';

export type ServiceId = 'remove' | 'upgrade' | 'copy' | 'alter';
export type ConsumableId = 'reverse' | 'free-draw' | 'joker-infusion' | 'step' | 'leap' | 'refill';

export const CONSUMABLES: { id: ConsumableId; name: string; icon: IconName; desc: string }[] = [
  { id: 'reverse', name: 'Reverse', icon: 'up-down-arrow', desc: 'Reverse the order of one column: the bottom card becomes the top.' },
  { id: 'free-draw', name: 'Free Draw', icon: 'wrapped-gift', desc: 'Draw a card that joins your combo instead of banking it.' },
  { id: 'joker-infusion', name: 'Joker Infusion', icon: 'clown-face', desc: 'A fresh Joker joins your combo.' },
  { id: 'step', name: 'Step', icon: 'footprints', desc: "Add a card of the active card's suit one rank up or down." },
  { id: 'leap', name: 'Leap', icon: 'kangaroo', desc: 'Your next play has Reach +2 (stacks with other Reach bonuses).' },
  { id: 'refill', name: 'Refill', icon: 'magic-wand', desc: 'Fill every empty column (and up to 6 columns) from the draw pile.' },
];

export interface PackSlot {
  kind: 'pack';
  pack: 'small' | 'big';
  cards: Card[];   // rolled at buy time? rolled up-front so it's reproducible
  picked: number;
  price: number;
  sold: boolean;
}
export interface RelicSlot { kind: 'relic'; relic: Relic; price: number; sold: boolean }
export interface ConsumableSlot { kind: 'consumable'; consumable: ConsumableId; price: number; sold: boolean }
export interface ServiceSlot { kind: 'service'; service: ServiceId; price: number; sold: boolean }
export type ShopSlot = PackSlot | RelicSlot | ConsumableSlot | ServiceSlot;

export interface ShopState {
  relics: RelicSlot[];
  packs: PackSlot[];
  services: ServiceSlot[];
  consumable: ConsumableSlot;
  rerolls: number;
  /** Clearance: "kind:index" of the sale item, e.g. "relics:0" */
  saleKey: string | null;
  /** Upgrade service: the modifier this shop applies (rolled once per shop). */
  serviceModifier: CardModifier;
}

export function rerollCost(shop: ShopState): number {
  return BALANCE.rerollBasePrice + shop.rerolls * BALANCE.rerollPriceStep;
}
export function removeCost(timesUsed: number): number {
  return BALANCE.removeBasePrice + timesUsed * BALANCE.removePriceStep;
}

function rollRelics(rng: Rng, owned: string[]): RelicSlot[] {
  const avail = RELICS.filter(r => (r.rarity === 'common' || r.rarity === 'rare') && !owned.includes(r.id));
  const slots: RelicSlot[] = [];
  for (let i = 0; i < BALANCE.shopRelicCount && avail.length > 0; i++) {
    const relic = pick(rng, avail);
    avail.splice(avail.indexOf(relic), 1);
    slots.push({ kind: 'relic', relic, price: BALANCE.relicPrice[relic.rarity], sold: false });
  }
  return slots;
}

function rollPacks(rng: Rng): PackSlot[] {
  const mk = (pack: 'small' | 'big'): PackSlot => ({
    kind: 'pack', pack,
    cards: Array.from({ length: pack === 'small' ? BALANCE.smallPackSize : BALANCE.bigPackSize }, () => makePackCard(rng)),
    picked: 0,
    price: pack === 'small' ? BALANCE.smallPackPrice : BALANCE.bigPackPrice,
    sold: false,
  });
  return [mk('small'), mk('big')];
}

function rollServices(): ServiceSlot[] {
  return [
    { kind: 'service', service: 'remove', price: 0, sold: false }, // price dynamic (removeCost)
    { kind: 'service', service: 'upgrade', price: BALANCE.upgradePrice, sold: false },
    { kind: 'service', service: 'copy', price: BALANCE.copyPrice, sold: false },
    { kind: 'service', service: 'alter', price: BALANCE.alterPrice, sold: false },
  ];
}

function rollConsumable(rng: Rng): ConsumableSlot {
  const c = pick(rng, CONSUMABLES);
  return { kind: 'consumable', consumable: c.id, price: BALANCE.consumablePrices[c.id], sold: false };
}

export function createShop(rng: Rng, ownedRelics: string[], relics: string[] = ownedRelics): ShopState {
  const shop: ShopState = {
    relics: rollRelics(rng, ownedRelics),
    packs: rollPacks(rng),
    services: rollServices(),
    consumable: rollConsumable(rng),
    rerolls: 0,
    saleKey: null,
    serviceModifier: pick(rng, SERVICE_MODIFIERS),
  };
  if (relics.includes('clearance')) rollClearance(rng, shop);
  return shop;
}

/** Clearance: mark one random purchasable slot at 50% off (rounded up). */
function rollClearance(rng: Rng, shop: ShopState) {
  const keys: string[] = [
    ...shop.relics.map((_, i) => `relics:${i}`),
    ...shop.packs.map((_, i) => `packs:${i}`),
    ...shop.services.filter(s => s.service !== 'remove').map(s => `services:${shop.services.indexOf(s)}`),
    'consumable:0',
  ];
  if (!keys.length) return;
  const key = keys[nextInt(rng, 0, keys.length - 1)];
  shop.saleKey = key;
}

/** Apply Tax Man (×1.25 ceil) and Clearance (50% off ceil) to a base price. */
export function priceFor(run: { relics: string[] }, shop: ShopState, key: string, base: number): number {
  let p = base;
  if (run.relics.includes('tax-man')) p = Math.ceil(p * BALANCE.taxManMult);
  if (shop.saleKey === key) p = Math.ceil(p * BALANCE.clearanceDiscount);
  return p;
}

export function rerollShop(rng: Rng, shop: ShopState, ownedRelics: string[], relics: string[] = ownedRelics) {
  shop.relics = rollRelics(rng, ownedRelics);
  shop.packs = rollPacks(rng);
  shop.services = rollServices();
  shop.consumable = rollConsumable(rng);
  shop.rerolls += 1;
  shop.saleKey = null;
  shop.serviceModifier = pick(rng, SERVICE_MODIFIERS);
  if (relics.includes('clearance')) rollClearance(rng, shop);
}

/** Upgrade service: the modifier offered this shop (rolled once per shop by caller). */
export function rollServiceModifier(rng: Rng): CardModifier {
  return pick(rng, SERVICE_MODIFIERS);
}
