import { RELICS, type Relic } from './relics';
import { SUITS } from './types';
import type { Rng } from './rng';
import { nextInt, pick } from './rng';
import { BALANCE } from './balance';

export interface EventChoice {
  id: string;
  label: string;
  disabled?: boolean;
  disabledReason?: string;
}

export interface EventDef {
  id: string;
  title: string;
  flavor: string;
  choices: EventChoice[];
}

const RARITY_ORDER = { common: 0, rare: 1, bad: -1 } as const;

export function randomRelicOfRarity(rng: Rng, rarity: 'common' | 'rare', exclude: string[]): Relic | null {
  const pool = RELICS.filter(r => r.rarity === rarity && !exclude.includes(r.id));
  return pool.length ? pick(rng, pool) : null;
}
export function randomBadRelic(rng: Rng, exclude: string[]): Relic | null {
  const pool = RELICS.filter(r => r.rarity === 'bad' && !exclude.includes(r.id));
  return pool.length ? pick(rng, pool) : null;
}
/** Random relic of same-or-better rarity than `rarity` (bad counts as common-tier for swaps: gives common or rare). */
export function randomSwapRelic(rng: Rng, rarity: 'common' | 'rare' | 'bad', exclude: string[]): Relic | null {
  const min = rarity === 'rare' ? 1 : 0;
  const pool = RELICS.filter(r => r.rarity !== 'bad' && RARITY_ORDER[r.rarity] >= min && !exclude.includes(r.id));
  return pool.length ? pick(rng, pool) : null;
}

export interface TransmuteResult { fromRank: number; toRank: number }
export interface RecolorResult { fromSuit: string; toSuit: string }

export function rollTransmutation(rng: Rng): TransmuteResult {
  const fromRank = nextInt(rng, 1, 13);
  let toRank = nextInt(rng, 1, 13);
  while (toRank === fromRank) toRank = nextInt(rng, 1, 13);
  return { fromRank, toRank };
}
export function rollRecolor(rng: Rng): RecolorResult {
  const fromSuit = pick(rng, SUITS);
  let toSuit = pick(rng, SUITS);
  while (toSuit === fromSuit) toSuit = pick(rng, SUITS);
  return { fromSuit, toSuit };
}

export function eventDefFor(
  eventId: string,
  ctx: { money: number; relics: string[]; transmute?: TransmuteResult; recolor?: RecolorResult },
): EventDef {
  switch (eventId) {
    case 'devils-bargain':
      return {
        id: eventId, title: "Devil's Bargain",
        flavor: 'A figure in a sharp suit slides two relics across the felt. One gleams. One rusts.',
        choices: [{ id: 'accept', label: 'Take the deal: gain a random rare relic AND a random bad relic' }],
      };
    case 'relic-swap': {
      const swappable = ctx.relics.length > 0;
      return {
        id: eventId, title: 'Relic Swap',
        flavor: 'A pawn-shop imp offers to trade one of your relics for something "just as good, probably better."',
        choices: [{
          id: 'swap', label: 'Swap one of your relics for a random relic of same-or-better rarity',
          disabled: !swappable, disabledReason: 'You have no relics to swap',
        }],
      };
    }
    case 'transmutation': {
      const t = ctx.transmute!;
      return {
        id: eventId, title: 'Transmutation',
        flavor: `The alchemist offers to turn every ${rankName(t.fromRank)} in your deck into a ${rankName(t.toRank)}.`,
        choices: [{ id: 'accept', label: `Transmute all ${rankName(t.fromRank)}s → ${rankName(t.toRank)}s` }],
      };
    }
    case 'recolor': {
      const r = ctx.recolor!;
      return {
        id: eventId, title: 'Recolor',
        flavor: `A painter offers to repaint every ${r.fromSuit} card in your deck as ${r.toSuit}.`,
        choices: [{ id: 'accept', label: `Recolor all ${r.fromSuit} → ${r.toSuit}` }],
      };
    }
    case 'shrine-of-life':
      return {
        id: eventId, title: 'Shrine of Life',
        flavor: 'A candlelit shrine hums with borrowed luck.',
        choices: [
          {
            id: 'pay', label: `Pay £${BALANCE.shrineLifePrice} for +1 life`,
            disabled: ctx.money < BALANCE.shrineLifePrice, disabledReason: `Needs £${BALANCE.shrineLifePrice}`,
          },
          { id: 'relic', label: 'Take a random bad relic for +1 life' },
        ],
      };
    default:
      return { id: eventId, title: 'Strange Happening', flavor: 'Nothing happens.', choices: [] };
  }
}

function rankName(r: number): string {
  return ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' } as Record<number, string>)[r] ?? String(r);
}
