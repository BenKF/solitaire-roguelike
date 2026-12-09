import type { Card, Suit } from './types';
import { SUITS } from './types';
import type { Rng } from './rng';
import { pick, nextFloat } from './rng';

let nextId = 1;
export function resetCardIds() { nextId = 1; }

export function standardDeck(withJokers = 0): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: nextId++, rank, suit });
    }
  }
  for (let i = 0; i < withJokers; i++) {
    deck.push({ id: nextId++, rank: 'joker', suit: 'joker' });
  }
  return deck;
}

export function makeJoker(): Card {
  return { id: nextId++, rank: 'joker', suit: 'joker' };
}

export function makeShopCard(rng: Rng): Card {
  const rank = Math.floor(nextFloat(rng) * 13) + 1;
  const suit: Suit = pick(rng, SUITS);
  const modifier = nextFloat(rng) < 0.5 ? 'mult2' : 'points10';
  return { id: nextId++, rank, suit, modifier };
}
