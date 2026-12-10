import type { Card, CardModifier } from './types';
import { SUITS } from './types';
import type { Rng } from './rng';
import { pick, nextFloat } from './rng';

let nextId = 1;
export function resetCardIds() { nextId = 1; }
/** After loading a save, keep new ids above every existing card id. */
export function setMinCardId(n: number) { if (n > nextId) nextId = n; }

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

export const PACK_MODIFIERS: CardModifier[] = ['mult2', 'points10', 'gold', 'steel', 'wildsuit', 'bridge', 'clock'];
/** service modifiers (no mega) */
export const SERVICE_MODIFIERS: CardModifier[] = ['mult2', 'points10'];

export function makeMegaJoker(): Card {
  return { id: nextId++, rank: 'joker', suit: 'joker', modifier: 'mega' };
}

/** A fresh plain card (never added to the deck — for spawned cards). */
export function makePlainCard(rng: Rng): Card {
  return { id: nextId++, rank: Math.floor(nextFloat(rng) * 13) + 1, suit: pick(rng, SUITS) };
}

export function makePackCard(rng: Rng): Card {
  const r = nextFloat(rng);
  if (r < 0.05) return makeMegaJoker();
  if (r < 0.20) return makeJoker();
  return { id: nextId++, rank: Math.floor(nextFloat(rng) * 13) + 1, suit: pick(rng, SUITS), modifier: pick(rng, PACK_MODIFIERS) };
}
