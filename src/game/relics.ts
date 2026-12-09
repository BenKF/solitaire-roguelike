import type { Suit } from './types';

export type RelicRarity = 'common' | 'rare' | 'bad';

export interface Relic {
  id: string;
  name: string;
  icon: string;
  description: string;
  rarity: RelicRarity;
  suit?: Suit;
}

export const RELICS: Relic[] = [
  { id: 'lantern', name: 'Lantern', icon: '🏮', rarity: 'common',
    description: 'Highlights which column cards can be played.' },
  { id: 'suit-hearts', name: 'Golden Heart', icon: '💛', rarity: 'common', suit: 'hearts',
    description: '♥ cards are worth +5 Points when combo\'d.' },
  { id: 'suit-diamonds', name: 'Golden Diamond', icon: '🔶', rarity: 'common', suit: 'diamonds',
    description: '♦ cards are worth +5 Points when combo\'d.' },
  { id: 'suit-clubs', name: 'Golden Club', icon: '🍀', rarity: 'common', suit: 'clubs',
    description: '♣ cards are worth +5 Points when combo\'d.' },
  { id: 'suit-spades', name: 'Golden Spade', icon: '♠️', rarity: 'common', suit: 'spades',
    description: '♠ cards are worth +5 Points when combo\'d.' },
  { id: 'mirror', name: 'Mirror', icon: '🪞', rarity: 'rare',
    description: 'You may also combo onto a card of the same rank.' },
  { id: 'lucky-seven', name: 'Lucky Seven', icon: '7️⃣', rarity: 'rare',
    description: 'Playing a 7 also pulls the card beneath it into the combo.' },
  { id: 'extra-column', name: 'Extra Column', icon: '🃏', rarity: 'rare',
    description: 'Rounds are dealt into one extra column (same cards, shorter columns).' },
  // Bad relics — only obtainable via events
  { id: 'rusty-ones', name: 'Rusty Ones', icon: '🦀', rarity: 'bad',
    description: 'All Aces are disabled: playing one ends and banks your combo.' },
  { id: 'paper-crowns', name: 'Paper Crowns', icon: '👑', rarity: 'bad',
    description: 'J, Q and K are worth only 1 Point.' },
  { id: 'short-fuse', name: 'Short Fuse', icon: '🧨', rarity: 'bad',
    description: 'Combos can be at most 5 cards long.' },
];

export const RELIC_BY_ID: Record<string, Relic> = Object.fromEntries(RELICS.map(r => [r.id, r]));
export const SUIT_RELIC_BONUS = 5;
