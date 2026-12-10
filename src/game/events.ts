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

const RARITY_ORDER = { common: 0, rare: 1, legendary: 2, bad: -1 } as const;

/** All relic pools go through here; legendaries are boss-reward/Cursed-Chest only. */
export function relicPool(rarities: Relic['rarity'][], exclude: string[]): Relic[] {
  return RELICS.filter(r => rarities.includes(r.rarity) && !exclude.includes(r.id));
}
export function randomRelicOfRarity(rng: Rng, rarity: 'common' | 'rare', exclude: string[]): Relic | null {
  const pool = relicPool([rarity], exclude);
  return pool.length ? pick(rng, pool) : null;
}
export function randomBadRelic(rng: Rng, exclude: string[]): Relic | null {
  const pool = relicPool(['bad'], exclude);
  return pool.length ? pick(rng, pool) : null;
}
/** Random relic of same-or-better rarity than `rarity` (bad counts as common-tier for swaps: gives common or rare). */
export function randomSwapRelic(rng: Rng, rarity: 'common' | 'rare' | 'legendary' | 'bad', exclude: string[]): Relic | null {
  const min = rarity === 'rare' ? 1 : 0;
  const pool = RELICS.filter(r => r.rarity !== 'bad' && r.rarity !== 'legendary' && RARITY_ORDER[r.rarity] >= min && !exclude.includes(r.id));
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

export function randomLegendary(rng: Rng, exclude: string[]): Relic | null {
  const pool = relicPool(['legendary'], exclude);
  return pool.length ? pick(rng, pool) : null;
}
export function legendariesLeft(exclude: string[]): boolean {
  return RELICS.some(r => r.rarity === 'legendary' && !exclude.includes(r.id));
}

export function eventDefFor(
  eventId: string,
  ctx: {
    money: number; relics: string[]; deckSize?: number;
    deck?: { rank: number | 'joker'; suit: string; modifier?: string }[];
    transmute?: TransmuteResult; recolor?: RecolorResult; altarRank?: number;
  },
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
        choices: [{
          id: 'accept', label: `Transmute all ${rankName(t.fromRank)}s → ${rankName(t.toRank)}s`,
          disabled: ctx.deck ? !ctx.deck.some(c => c.rank === t.fromRank) : false,
          disabledReason: `No ${rankName(t.fromRank)}s in your deck`,
        }],
      };
    }
    case 'recolor': {
      const r = ctx.recolor!;
      return {
        id: eventId, title: 'Recolor',
        flavor: `A painter offers to repaint every ${r.fromSuit} card in your deck as ${r.toSuit}.`,
        choices: [{
          id: 'accept', label: `Recolor all ${r.fromSuit} → ${r.toSuit}`,
          disabled: ctx.deck ? !ctx.deck.some(c => c.suit === r.fromSuit) : false,
          disabledReason: `No ${r.fromSuit} cards in your deck`,
        }],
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
    case 'card-sharp':
      return {
        id: eventId, title: 'The Card Sharp',
        flavor: 'A sharp-eyed dealer fans a coin between their fingers. "Double or nothing?"',
        choices: [
          { id: 'bet10', label: `Bet £${BALANCE.cardSharpBet}`, disabled: ctx.money < BALANCE.cardSharpBet, disabledReason: `Needs £${BALANCE.cardSharpBet}` },
          { id: 'bethalf', label: `Bet half your money (min £${BALANCE.cardSharpMinHalf})`, disabled: ctx.money < BALANCE.cardSharpMinHalf * 2, disabledReason: `Needs £${BALANCE.cardSharpMinHalf * 2}` },
        ],
      };
    case 'wishing-well':
      return {
        id: eventId, title: 'Wishing Well',
        flavor: 'Coins glitter at the bottom of the well. One of them might be a relic.',
        choices: [{ id: 'pay', label: `Toss in £${BALANCE.wishingWellPrice}`, disabled: ctx.money < BALANCE.wishingWellPrice, disabledReason: `Needs £${BALANCE.wishingWellPrice}` }],
      };
    case 'library':
      return {
        id: eventId, title: 'The Library',
        flavor: 'Dusty shelves of loose playing cards. Take one — just one.',
        choices: [{ id: 'take', label: 'Browse the shelves' }],
      };
    case 'purge':
      return {
        id: eventId, title: 'The Purge',
        flavor: 'A bonfire of cards. Feed it, and lighten your deck.',
        choices: [{
          id: 'pay', label: `Pay £${BALANCE.purgePrice}, remove up to ${BALANCE.purgeMaxCards} cards`,
          disabled: ctx.money < BALANCE.purgePrice || (ctx.deckSize ?? 0) <= 1,
          disabledReason: ctx.money < BALANCE.purgePrice ? `Needs £${BALANCE.purgePrice}` : 'Deck too small',
        }],
      };
    case 'cursed-chest':
      return {
        id: eventId, title: 'Cursed Chest',
        flavor: 'Something wonderful and something terrible rattle inside.',
        choices: [{
          id: 'open', label: 'Open it: gain a legendary relic AND 2 bad relics',
          disabled: !legendariesLeft(ctx.relics), disabledReason: 'No legendaries remain',
        }],
      };
    case 'duplicator':
      return {
        id: eventId, title: 'The Duplicator',
        flavor: 'A brass machine hums. Feed it a card and it spits out a twin.',
        choices: [{ id: 'copy', label: 'Copy a card of your choice for free' }],
      };
    case 'upgrade-altar': {
      const r = ctx.altarRank ?? 1;
      return {
        id: eventId, title: 'Upgrade Altar',
        flavor: `An altar glows, etched with the mark of the ${rankName(r)}.`,
        choices: [{
          id: 'accept', label: `Every unmodified ${rankName(r)} in your deck gains ×2 Mult`,
          disabled: ctx.deck ? !ctx.deck.some(c => c.rank === r && !c.modifier) : false,
          disabledReason: `No unmodified ${rankName(r)}s in your deck`,
        }],
      };
    }
    case 'practice-table':
      return {
        id: eventId, title: 'Practice Table',
        flavor: 'A quiet table. No stakes, no risk — just a little spending money.',
        choices: [{ id: 'play', label: `Play a relaxed round (earn £ per ${BALANCE.practiceScoreDivisor} points)` }],
      };
    case 'secret-room':
      return {
        id: eventId, title: 'Secret Room',
        flavor: 'Three doors. Behind each, something different. Choose once.',
        choices: [{ id: 'door', label: 'Pick a door' }],
      };
    default:
      return { id: eventId, title: 'Strange Happening', flavor: 'Nothing happens.', choices: [] };
  }
}

function rankName(r: number): string {
  return ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' } as Record<number, string>)[r] ?? String(r);
}
