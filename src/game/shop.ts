import { BALANCE } from './balance';
import type { Card } from './types';
import { makeJoker, makeShopCard } from './cards';
import { RELICS, type Relic } from './relics';
import type { Rng } from './rng';
import { nextFloat, pick } from './rng';

export interface ShopSlot {
  kind: 'relic' | 'card';
  relic?: Relic;
  card?: Card;
  price: number;
  sold: boolean;
}

export interface ShopState {
  relics: ShopSlot[];
  cards: ShopSlot[];
  rerolls: number;
}

export function rerollCost(shop: ShopState): number {
  return BALANCE.rerollBasePrice + shop.rerolls * BALANCE.rerollPriceStep;
}
export function removeCost(timesUsed: number): number {
  return BALANCE.removeBasePrice + timesUsed * BALANCE.removePriceStep;
}

function rollRelics(rng: Rng, owned: string[]): ShopSlot[] {
  const avail = RELICS.filter(r => r.rarity !== 'bad' && !owned.includes(r.id));
  const slots: ShopSlot[] = [];
  for (let i = 0; i < BALANCE.shopRelicCount && avail.length > 0; i++) {
    const relic = pick(rng, avail);
    avail.splice(avail.indexOf(relic), 1);
    slots.push({ kind: 'relic', relic, price: BALANCE.relicPrice[relic.rarity], sold: false });
  }
  return slots;
}

function rollCards(rng: Rng): ShopSlot[] {
  const slots: ShopSlot[] = [];
  for (let i = 0; i < BALANCE.shopCardCount; i++) {
    if (nextFloat(rng) < BALANCE.jokerSlotChance) {
      slots.push({ kind: 'card', card: makeJoker(), price: BALANCE.jokerPrice, sold: false });
    } else {
      slots.push({ kind: 'card', card: makeShopCard(rng), price: BALANCE.cardModifierPrice, sold: false });
    }
  }
  return slots;
}

export function createShop(rng: Rng, ownedRelics: string[]): ShopState {
  return { relics: rollRelics(rng, ownedRelics), cards: rollCards(rng), rerolls: 0 };
}

export function rerollShop(rng: Rng, shop: ShopState, ownedRelics: string[]) {
  shop.relics = rollRelics(rng, ownedRelics);
  shop.cards = rollCards(rng);
  shop.rerolls += 1;
}
