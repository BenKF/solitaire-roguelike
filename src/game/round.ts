import type { Card } from './types';
import type { Rng } from './rng';
import { shuffle } from './rng';
import { BALANCE } from './balance';
import type { RoundRules } from './rules';

export interface RoundState {
  /** columns[i] bottom→top; last element is the top (playable) card */
  columns: Card[][];
  /** stock[0] is the top card to draw */
  stock: Card[];
  combo: Card[];
  discard: Card[];
  roundScore: number;
  lastBanked: number;
  over: boolean;
  rules: RoundRules;
}

export interface RoundResult {
  score: number;
  target: number;
  success: boolean;
  stockLeft: number;
  reward: number;
  winBonus: number;
  miniboss: boolean;
}

export function createRound(deck: Card[], rules: RoundRules, rng: Rng): RoundState {
  const shuffled = shuffle(rng, [...deck]);
  const dealt = Math.floor(shuffled.length / 2);
  const columns: Card[][] = Array.from({ length: rules.columns }, () => []);
  for (let i = 0; i < dealt; i++) {
    columns[i % rules.columns].push(shuffled[i]);
  }
  const stock = shuffled.slice(dealt).reverse(); // stock[0] = top
  const state: RoundState = {
    columns, stock, combo: [], discard: [],
    roundScore: 0, lastBanked: 0, over: false, rules,
  };
  autoDraw(state);
  return state;
}

function drawCards(state: RoundState) {
  const n = state.rules.drawCount;
  const drawn: Card[] = [];
  for (let i = 0; i < n && state.stock.length > 0; i++) {
    drawn.push(state.stock.shift()!);
  }
  for (let i = 0; i < drawn.length; i++) {
    if (i === drawn.length - 1) state.combo = [drawn[i]];
    else state.discard.push(drawn[i]);
  }
}

function autoDraw(state: RoundState) {
  drawCards(state);
}

export function comboScore(state: RoundState, combo: Card[] = state.combo): number {
  if (combo.length <= 1) return 0;
  let points = 0;
  let mult = combo.length;
  for (const c of combo) {
    points += state.rules.cardPoints(c) + state.rules.cardPointBonus(c);
    mult += state.rules.cardMultBonus(c);
  }
  return points * mult;
}

export function comboBreakdown(state: RoundState): { points: number; mult: number; score: number } {
  let points = 0;
  let mult = state.combo.length;
  for (const c of state.combo) {
    points += state.rules.cardPoints(c) + state.rules.cardPointBonus(c);
    mult += state.rules.cardMultBonus(c);
  }
  const score = state.combo.length <= 1 ? 0 : points * mult;
  return { points, mult, score };
}

export function bankCombo(state: RoundState) {
  const s = comboScore(state);
  state.roundScore += s;
  state.lastBanked = s;
}

/** Ranks consecutive ±1; K(13)↔A(1) wraps; jokers are wild both ways. */
export function cardsMatch(rules: RoundRules, a: Card, b: Card): boolean {
  if (a.rank === 'joker' || b.rank === 'joker') return true;
  const ra = a.rank as number, rb = b.rank as number;
  if (ra === rb) return rules.allowSameRank;
  if (Math.abs(ra - rb) === 1) return true;
  if (rules.wrapAround && Math.abs(ra - rb) === 12) return true;
  return false;
}

export function activeCard(state: RoundState): Card | null {
  return state.combo.length ? state.combo[state.combo.length - 1] : null;
}

export function isValidMove(state: RoundState, columnIndex: number): boolean {
  if (state.over) return false;
  const col = state.columns[columnIndex];
  if (!col || col.length === 0) return false;
  const active = activeCard(state);
  if (!active) return false;
  return cardsMatch(state.rules, active, col[col.length - 1]);
}

export function validMoves(state: RoundState): number[] {
  const out: number[] = [];
  for (let i = 0; i < state.columns.length; i++) {
    if (isValidMove(state, i)) out.push(i);
  }
  return out;
}

function applyComboCard(state: RoundState, card: Card) {
  state.combo.push(card);
  if (state.rules.maxComboLength !== null && state.combo.length >= state.rules.maxComboLength) {
    bankCombo(state);
    state.combo = [card];
  }
}

function checkOver(state: RoundState) {
  if (isRoundOver(state)) {
    bankCombo(state);
    state.over = true;
  }
}

/**
 * Play the top card of a column.
 * Normal: joins the combo. Disabled: banks current combo (card excluded) and
 * becomes the start of a new combo. Lucky Seven: newly exposed top card of the
 * same column auto-joins (chaining on further 7s; disabled rule applies).
 */
export function playColumn(state: RoundState, columnIndex: number): boolean {
  if (!isValidMove(state, columnIndex)) return false;
  const card = state.columns[columnIndex].pop()!;
  if (state.rules.isDisabled(card, columnIndex)) {
    bankCombo(state);
    state.combo = [card];
  } else {
    applyComboCard(state, card);
  }
  // Lucky Seven
  if (state.rules.luckySeven && card.rank === 7) {
    let col = state.columns[columnIndex];
    while (col.length > 0) {
      const next = col[col.length - 1];
      col.pop()!;
      if (state.rules.isDisabled(next, columnIndex)) {
        bankCombo(state);
        state.combo = [next];
        break;
      }
      applyComboCard(state, next);
      if (next.rank !== 7) break;
      col = state.columns[columnIndex];
    }
  }
  checkOver(state);
  return true;
}

/** Draw from the stock: bank combo, drawn card(s) start a new combo. */
export function draw(state: RoundState): boolean {
  if (state.over || state.stock.length === 0) return false;
  bankCombo(state);
  drawCards(state);
  checkOver(state);
  return true;
}

export function isRoundOver(state: RoundState): boolean {
  if (state.over) return true;
  if (state.columns.every(c => c.length === 0)) return true;
  if (state.stock.length === 0 && validMoves(state).length === 0) return true;
  return false;
}

export function finishRound(state: RoundState): RoundResult {
  const success = state.roundScore >= state.rules.targetScore;
  const winBonus = state.rules.winBonus ?? BALANCE.roundWinBonus;
  const reward = state.stock.length * BALANCE.rewardPerStockCard
    + (success ? winBonus : 0);
  return {
    score: state.roundScore,
    target: state.rules.targetScore,
    success,
    stockLeft: state.stock.length,
    reward,
    winBonus,
    miniboss: !!state.rules.miniboss,
  };
}

/** How many top cards of a column are visible (face-up). */
export function columnVisibleCount(state: RoundState, columnIndex: number): number {
  const depth = state.rules.visibleDepth[columnIndex];
  return Math.min(depth, state.columns[columnIndex].length);
}
