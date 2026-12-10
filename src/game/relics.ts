import type { Card, Suit } from './types';
import type { IconName } from './icons';
import { BALANCE } from './balance';
import { suitRunInfo, trailingStraightLen } from './round';

export type RelicRarity = 'common' | 'rare' | 'legendary' | 'bad';

export interface RelicStatusCtx {
  run: { relics: string[]; relicState: Record<string, number> };
  round: {
    relicState: Record<string, number>;
    combo: Card[];
    bankedCombos: { cards: number; score: number }[];
  } | null;
}
export interface RelicStatus {
  counter?: string;
  spent?: boolean;
}

export interface Relic {
  id: string;
  name: string;
  icon: IconName;
  description: string;
  rarity: RelicRarity;
  suit?: Suit;
  status?(ctx: RelicStatusCtx): RelicStatus;
}

const roundUsed = (key: string) => (ctx: RelicStatusCtx): RelicStatus => ({
  spent: (ctx.round?.relicState[key] ?? 0) > 0,
});

export const RELICS: Relic[] = [
  // ---------- common ----------
  { id: 'suit-hearts', name: 'Golden Heart', icon: 'yellow-heart', rarity: 'common', suit: 'hearts',
    description: '♥ cards are worth +5 Points when combo\'d.' },
  { id: 'suit-diamonds', name: 'Golden Diamond', icon: 'gem-stone', rarity: 'common', suit: 'diamonds',
    description: '♦ cards are worth +5 Points when combo\'d.' },
  { id: 'suit-clubs', name: 'Golden Club', icon: 'four-leaf-clover', rarity: 'common', suit: 'clubs',
    description: '♣ cards are worth +5 Points when combo\'d.' },
  { id: 'suit-spades', name: 'Golden Spade', icon: 'spade-suit', rarity: 'common', suit: 'spades',
    description: '♠ cards are worth +5 Points when combo\'d.' },
  { id: 'chip-stack', name: 'Chip Stack', icon: 'slot-machine', rarity: 'common',
    description: '+1 Mult on every combo.' },
  { id: 'loaded-dice', name: 'Loaded Dice', icon: 'game-die', rarity: 'common',
    description: 'The first scoring combo each round gets ×2 Mult.',
    status: roundUsed('loadedDice') },
  { id: 'piggy-bank', name: 'Piggy Bank', icon: 'pig-face', rarity: 'common',
    description: 'End of round: +£1 per £10 you hold (max £5).' },
  { id: 'spare-change', name: 'Spare Change', icon: 'pound-banknote', rarity: 'common',
    description: '+£1 for every banked combo of 4+ cards.' },
  { id: 'face-value', name: 'Face Value', icon: 'prince', rarity: 'common',
    description: 'J, Q and K are worth 15 Points.' },
  { id: 'low-roller', name: 'Low Roller', icon: 'shrimp', rarity: 'common',
    description: 'A–5 cards are worth double base Points.' },
  { id: 'even-steven', name: 'Even Steven', icon: 'abacus', rarity: 'common',
    description: 'Even-rank cards are worth +3 Points.' },
  { id: 'odd-todd', name: 'Odd Todd', icon: 'pool-8-ball', rarity: 'common',
    description: 'Odd-rank cards are worth +3 Points.' },
  { id: 'peek', name: 'Peek', icon: 'eye', rarity: 'common',
    description: 'The top card of the draw pile is always visible.' },
  { id: 'second-wind', name: 'Second Wind', icon: 'wind-face', rarity: 'common',
    description: 'The first draw each round joins your combo instead of banking it.',
    status: roundUsed('secondWind') },
  { id: 'pocket-watch', name: 'Pocket Watch', icon: 'stopwatch', rarity: 'common',
    description: '+3 cards in the draw pile each round.' },
  { id: 'clearance', name: 'Clearance', icon: 'label', rarity: 'common',
    description: 'Each shop marks one random item at 50% off.' },
  { id: 'sweeper', name: 'Sweeper', icon: 'broom', rarity: 'common',
    description: '+£1 the first time each column is emptied each round.',
    status: (ctx) => ({ counter: `${ctx.round?.relicState['sweeper'] ?? 0}` }) },

  // ---------- rare ----------
  { id: 'mirror', name: 'Mirror', icon: 'mirror', rarity: 'rare',
    description: 'You may also combo onto a card of the same rank.' },
  { id: 'lucky-seven', name: 'Lucky Seven', icon: 'keycap-7', rarity: 'rare',
    description: 'Playing a 7 also pulls the card beneath it into the combo.' },
  { id: 'extra-column', name: 'Extra Column', icon: 'classical-building', rarity: 'rare',
    description: 'Rounds are dealt into one extra column (same cards, shorter columns).' },
  { id: 'golden-ticket', name: 'Golden Ticket', icon: 'ticket', rarity: 'rare',
    description: 'Clear every column → round score ×1.5.' },
  { id: 'double-agent', name: 'Double Agent', icon: 'detective', rarity: 'rare',
    description: 'Reach +1: cards match up to 1 extra rank away (stacks).' },
  { id: 'royal-flush', name: 'Royal Flush', icon: 'crown', rarity: 'rare',
    description: 'Every run of 3 same-suit cards in a combo: +5 Mult.',
    status: (ctx) => ({ counter: `${ctx.round ? suitRunInfo(ctx.round.combo).trailing : 0}/${BALANCE.royalFlushRun}` }) },
  { id: 'straight-shooter', name: 'Straight Shooter', icon: 'bullseye', rarity: 'rare',
    description: 'A 5-card straight run in one combo doubles that combo.',
    status: (ctx) => ({ counter: `${ctx.round ? Math.min(trailingStraightLen(ctx.round.combo), BALANCE.straightRun) : 0}/${BALANCE.straightRun}` }) },
  { id: 'snowball', name: 'Snowball', icon: 'snowflake', rarity: 'rare',
    description: 'Each combo gets +½ the previous combo\'s length as Mult.',
    status: (ctx) => { const n = ctx.round?.bankedCombos.length ? ctx.round.bankedCombos[ctx.round.bankedCombos.length - 1].cards : 0; return { counter: `+${Math.floor(n / 2)}` }; } },
  { id: 'phoenix', name: 'Phoenix', icon: 'phoenix', rarity: 'rare',
    description: 'Once per run, a failed round costs no life.',
    status: (ctx) => ({ spent: (ctx.run.relicState['phoenix'] ?? 0) > 0 }) },
  { id: 'bottomless', name: 'Bottomless Deck', icon: 'infinity', rarity: 'rare',
    description: 'When the draw pile empties, 3 fresh cards appear (once per round).',
    status: roundUsed('bottomless') },
  { id: 'gamblers-coin', name: "Gambler's Coin", icon: 'coin', rarity: 'rare',
    description: 'Each draw has a 25% chance to keep your combo alive.' },
  { id: 'echo', name: 'Echo', icon: 'megaphone', rarity: 'rare',
    description: 'Your best combo of the round scores again at round end.' },
  { id: 'jokers-wild', name: "Joker's Wild", icon: 'person-juggling', rarity: 'rare',
    description: 'The first time each column is emptied, a Joker appears in it.',
    status: (ctx) => ({ counter: `${ctx.round?.relicState['jokersWild'] ?? 0}` }) },

  // ---------- legendary (boss rewards only) ----------
  { id: 'midas-touch', name: 'Midas Touch', icon: 'sparkles', rarity: 'legendary',
    description: 'Earn £3 per card left in the draw pile (instead of £2).' },
  { id: 'infinite-loop', name: 'Infinite Loop', icon: 'repeat-button', rarity: 'legendary',
    description: 'Emptying a column refills it with the top draw-pile card (once per column).' },
  { id: 'house-edge', name: 'House Edge', icon: 'house', rarity: 'legendary',
    description: 'All score targets are reduced by 15%.' },

  // ---------- bad (events only) ----------
  { id: 'rusty-ones', name: 'Rusty Ones', icon: 'crab', rarity: 'bad',
    description: 'All Aces are disabled: playing one ends and banks your combo.' },
  { id: 'paper-crowns', name: 'Paper Crowns', icon: 'scroll', rarity: 'bad',
    description: 'J, Q and K are worth only 1 Point.' },
  { id: 'short-fuse', name: 'Short Fuse', icon: 'firecracker', rarity: 'bad',
    description: 'Combos can be at most 5 cards long.' },
  { id: 'leaky-pockets', name: 'Leaky Pockets', icon: 'hole', rarity: 'bad',
    description: 'Lose £2 at the end of every round.' },
  { id: 'heavy-deck', name: 'Heavy Deck', icon: 'rock', rarity: 'bad',
    description: 'Two buried cards per column stay face-down until they reach the top.' },
  { id: 'sticky-fingers', name: 'Sticky Fingers', icon: 'honey-pot', rarity: 'bad',
    description: 'On your first play each round, only the leftmost valid column works.' },
  { id: 'tax-man', name: 'Tax Man', icon: 'receipt', rarity: 'bad',
    description: 'Every shop price is 25% higher.' },
  { id: 'cracked-mirror', name: 'Cracked Mirror', icon: 'broken-heart', rarity: 'bad',
    description: 'At round end, your best combo score is halved and subtracted.' },
];

export const RELIC_BY_ID: Record<string, Relic> = Object.fromEntries(RELICS.map(r => [r.id, r]));
export const SUIT_RELIC_BONUS = 5;
export const SUIT_RELIC_IDS = ['suit-hearts', 'suit-diamonds', 'suit-clubs', 'suit-spades'] as const;
