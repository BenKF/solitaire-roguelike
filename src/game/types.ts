export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type CardModifier = 'mult2' | 'points10';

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
