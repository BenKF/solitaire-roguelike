import type { Card } from './types';
import type { Rng } from './rng';
import { createRound, isValidMove, playColumn, draw, isRoundOver, finishRound, type RoundState } from './round';
import { computeRoundRules } from './rules';
import type { MapNode } from './map';

/** Greedy bot: plays the valid move whose column exposes the deepest follow-on
 *  chain (1-ply lookahead); draws when no valid move exists. */
export function botRound(
  deck: Card[],
  node: Pick<MapNode, 'type' | 'modifier' | 'bossId' | 'globalIndex' | 'floor'>,
  relics: string[],
  rng: Rng,
  seed = 1,
): { score: number; success: boolean; target: number } {
  const rules = computeRoundRules({ relics, seed }, node as MapNode);
  const state: RoundState = createRound(deck, rules, rng);
  let guard = 0;
  while (!isRoundOver(state) && guard++ < 2000) {
    let best = -1, bestDepth = -1;
    for (let i = 0; i < state.columns.length; i++) {
      if (!isValidMove(state, i)) continue;
      // prefer the move that leaves the longest immediate chain
      const depth = chainDepth(state, i);
      if (depth > bestDepth) { bestDepth = depth; best = i; }
    }
    if (best >= 0) playColumn(state, best);
    else if (!draw(state)) break;
  }
  const res = finishRound(state);
  return { score: res.score, success: res.success, target: res.target };
}

function chainDepth(state: RoundState, columnIndex: number): number {
  // clone-lite: simulate playing from this column repeatedly
  const clone: RoundState = {
    ...state,
    columns: state.columns.map(c => [...c]),
    stock: [...state.stock],
    combo: [...state.combo],
    discard: [...state.discard],
  };
  let depth = 0;
  let col = columnIndex;
  while (isValidMove(clone, col) && depth < 60) {
    playColumn(clone, col);
    depth++;
    // find any next valid move
    col = -1;
    for (let i = 0; i < clone.columns.length; i++) {
      if (isValidMove(clone, i)) { col = i; break; }
    }
    if (col === -1) break;
  }
  return depth;
}
