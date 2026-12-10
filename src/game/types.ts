export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type CardModifier = 'mult2' | 'points10' | 'gold' | 'steel' | 'wildsuit' | 'bridge' | 'clock' | 'mega';

export interface Card {
  id: number;
  /** 1..13 (A..K) or 'joker' */
  rank: number | 'joker';
  suit: Suit | 'joker';
  modifier?: CardModifier;
}

export const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
export const SUIT_SYMBOL: Record<Suit | 'joker', string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
  joker: '★',
};
export const RANK_LABEL: Record<number, string> = {
  1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7',
  8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K',
};

export function rankLabel(card: Card): string {
  return card.rank === 'joker' ? 'JKR' : RANK_LABEL[card.rank];
}
export function isRed(card: Card): boolean {
  return card.suit === 'hearts' || card.suit === 'diamonds';
}

export const MODIFIER_INFO: Record<CardModifier, { name: string; badge: string; desc: string }> = {
  mult2: { name: 'Mult +2', badge: '+2×', desc: '+2 Mult when in a scoring combo' },
  points10: { name: 'Points +10', badge: '+10', desc: '+10 Points when in a scoring combo' },
  gold: { name: 'Gold', badge: '£', desc: '+£3 when played' },
  steel: { name: 'Steel', badge: '⛨', desc: '+5 Points per card after it in the combo' },
  wildsuit: { name: 'Wild Suit', badge: '🌈', desc: 'Counts as every suit (suit relics & suit runs)' },
  bridge: { name: 'Bridge', badge: '±2', desc: 'Reach +1 when this card is involved (stacks)' },
  clock: { name: 'Clock', badge: '⏱', desc: 'When played, returns a spent card to the draw pile' },
  mega: { name: 'Mega Joker', badge: '★', desc: 'Wild joker, +4 Mult' },
};
