import type { Card } from './types';
import { createRng, nextFloat, nextInt, type Rng } from './rng';
import { shuffle } from './rng';
import { BALANCE } from './balance';
import type { RoundRules } from './rules';
import type { ConsumableId } from './shop';
import { makeJoker, makePlainCard } from './cards';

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
  /** round-level seeded rng (relic effects etc.) — never Math.random */
  rng: Rng;
  /** per-round relic counters/state */
  relicState: Record<string, number>;
  /** cards from banked combos, in order */
  spent: Card[];
  bankedCombos: { cards: number; score: number }[];
  /** columnsCleared[i] = column i has been emptied at least once */
  columnsCleared: boolean[];
  drawsMade: number;
  cardsPlayed: number;
  /** round-level £ from card/relic effects; added to the reward */
  moneyEarned: number;
  /** heavy deck: card ids that render face-down until they reach the top */
  hiddenCardIds: number[];
  /** draw-pile size right after the deal (dealer phase thresholds) */
  startingStock: number;
  phaseIndex: number;
  /** Leap consumable: next combo addition may be ±2 */
  leapActive: boolean;
  /** transient UI flash ("Coin!", "Phase 2/3: …") — cleared by the UI */
  flash: string | null;
  /** relic ids that fired during the latest action (HUD bounce) */
  triggers: string[];
  /** increments once per player action; lets the HUD replay animations */
  actionSeq: number;
}

export interface RoundResult {
  phoenixSaved?: boolean;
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
  // stockDelta moves cards between columns and the draw pile
  const baseDealt = Math.floor(shuffled.length / 2);
  const dealCount = Math.max(rules.columns, baseDealt - rules.stockDelta);
  const columns: Card[][] = Array.from({ length: rules.columns }, () => []);
  for (let i = 0; i < dealCount; i++) {
    columns[i % rules.columns].push(shuffled[i]);
  }
  let stock = shuffled.slice(dealCount).reverse(); // stock[0] = top
  const state: RoundState = {
    columns, stock, combo: [], discard: [],
    roundScore: 0, lastBanked: 0, over: false, rules,
    rng: createRng(nextInt(rng, 0, 0xffffffff)),
    relicState: {},
    spent: [],
    bankedCombos: [],
    columnsCleared: new Array(rules.columns).fill(false),
    drawsMade: 0,
    cardsPlayed: 0,
    moneyEarned: 0,
    hiddenCardIds: [],
    startingStock: stock.length,
    phaseIndex: 0,
    leapActive: false,
    flash: rules.phaseLabel ?? null,
    triggers: [],
    actionSeq: 0,
  };
  // Heavy Deck: 2 random non-top cards per column stay face-down until top
  if (rules.heavyDeck) {
    for (const col of columns) {
      const buried = col.length - 1;
      const picks = new Set<number>();
      while (picks.size < Math.min(BALANCE.heavyDeckHiddenPerColumn, buried)) {
        picks.add(nextInt(state.rng, 0, buried - 1));
      }
      for (const p of picks) state.hiddenCardIds.push(col[p].id);
    }
  }
  autoDraw(state);
  if (rules.stockCap !== null && state.stock.length > rules.stockCap) {
    state.stock = state.stock.slice(0, rules.stockCap); // extras set aside
  }
  state.startingStock = state.stock.length;
  return state;
}

function drawCards(state: RoundState, joinCombo: boolean) {
  const n = state.rules.drawCount;
  const drawn: Card[] = [];
  for (let i = 0; i < n && state.stock.length > 0; i++) {
    drawn.push(state.stock.shift()!);
  }
  for (let i = 0; i < drawn.length; i++) {
    const last = i === drawn.length - 1;
    if (last) {
      if (joinCombo) applyComboCard(state, drawn[i]);
      else state.combo = [drawn[i]];
    } else {
      state.discard.push(drawn[i]);
    }
  }
}

function autoDraw(state: RoundState) {
  drawCards(state, false);
}

// ---------------------------------------------------------------- scoring

/** longest strictly-monotonic (±1, wrapping) run length ending at the combo's tail */
export function trailingStraightLen(combo: Card[]): number {
  if (combo.length < 2) return combo.length;
  let len = 1;
  for (let i = combo.length - 1; i > 0; i--) {
    const a = combo[i - 1], b = combo[i];
    if (a.rank === 'joker' || b.rank === 'joker') { len++; continue; }
    const d = Math.abs(a.rank - b.rank);
    // same direction as the pair before? accept either direction, but must be ±1
    if (d === 1 || d === 12) len++;
    else break;
  }
  return len;
}

/** true if the combo contains `n` strictly-climbing-or-falling-by-1 cards in a row
 *  (wrap counts, jokers fit anywhere). */
function hasStraightRun(combo: Card[], n: number): boolean {
  if (combo.length < n) return false;
  for (let s = 0; s + n <= combo.length; s++) {
    for (const dir of [1, -1] as const) {
      let ok = true;
      let expect: number | null = null;
      for (let k = 0; k < n; k++) {
        const card = combo[s + k];
        if (card.rank === 'joker') { if (expect !== null) expect += dir; continue; }
        const r = ((card.rank - 1) % 13 + 13) % 13 + 1;
        if (expect === null) expect = r + dir;
        else {
          const want: number = ((expect - 1) % 13 + 13) % 13 + 1;
          if (r !== want) { ok = false; break; }
          expect = want + dir;
        }
      }
      if (ok) return true;
    }
  }
  return false;
}

/** maximal same-suit run info: {bonusRuns: total floor(len/3), trailingLen} */
export function suitRunInfo(combo: Card[]): { bonus: number; trailing: number } {
  let bonus = 0, runLen = 0, runSuit: Card['suit'] | null = null, trailing = 0;
  for (const c of combo) {
    const wild = c.modifier === 'wildsuit' || c.rank === 'joker';
    if (runLen === 0) { runLen = 1; runSuit = wild ? null : c.suit; }
    else if (wild || runSuit === null || c.suit === runSuit) {
      runLen++;
      if (!wild) runSuit = c.suit;
    } else {
      bonus += Math.floor(runLen / BALANCE.royalFlushRun);
      runLen = 1; runSuit = c.suit;
    }
  }
  bonus += Math.floor(runLen / BALANCE.royalFlushRun);
  trailing = Math.min(runLen, BALANCE.royalFlushRun);
  return { bonus, trailing };
}

export interface ComboBreakdown {
  points: number;
  mult: number;
  score: number;
  tags: string[];
}

/** Pure scoring per spec: Points×Mult with all modifiers; live scorebar shows this. */
export function scoreCombo(state: RoundState, combo: Card[] = state.combo): ComboBreakdown {
  const tags: string[] = [];
  let points = 0;
  let mult = combo.length;
  combo.forEach((c, i) => {
    points += state.rules.cardPoints(c) + state.rules.cardPointBonus(c);
    mult += state.rules.cardMultBonus(c);
    if (c.modifier === 'steel') {
      points += BALANCE.steelBonusPerCardAfter * (combo.length - 1 - i);
    }
  });
  // relic effects fire left-to-right in run.relics order: additive Mult at each
  // relic's position, ×Mult and score-level ×2 applied where that relic sits.
  let score: number | null = null;
  for (const e of state.rules.comboEffects) {
    switch (e.kind) {
      case 'chip-stack':
        mult += 1; tags.push('+1 Chip Stack'); break;
      case 'snowball':
        if (state.bankedCombos.length) {
          const bonus = Math.floor(state.bankedCombos[state.bankedCombos.length - 1].cards / 2);
          if (bonus) { mult += bonus; tags.push(`+${bonus} Snowball`); }
        }
        break;
      case 'royal-flush': {
        const { bonus } = suitRunInfo(combo);
        if (bonus) { mult += bonus * BALANCE.royalFlushMult; tags.push(`+${bonus * BALANCE.royalFlushMult} Royal Flush`); }
        break;
      }
      case 'loaded-dice':
        if (!state.relicState.loadedDice) { mult *= 2; tags.push('×2 Loaded Dice'); }
        break;
      case 'straight-shooter':
        if (hasStraightRun(combo, BALANCE.straightRun)) {
          score = (score ?? points * mult) * 2;
          tags.push('×2 Straight');
        }
        break;
    }
  }
  score = score ?? points * mult;
  if (state.rules.minComboToScore && combo.length < state.rules.minComboToScore) {
    score = 0;
    tags.push(`needs ${state.rules.minComboToScore}+ cards`);
  }
  if (combo.length <= 1) score = 0;
  return { points, mult, score, tags };
}

export function comboScore(state: RoundState, combo: Card[] = state.combo): number {
  return scoreCombo(state, combo).score;
}

export function comboBreakdown(state: RoundState): ComboBreakdown {
  return scoreCombo(state);
}

export function bankCombo(state: RoundState) {
  const s = scoreCombo(state).score;
  if (s > 0) {
    for (const e of state.rules.comboEffects) {
      if (e.kind === 'chip-stack') triggered(state, e.source);
      else if (e.kind === 'snowball' && state.bankedCombos.length) triggered(state, e.source);
      else if (e.kind === 'royal-flush' && suitRunInfo(state.combo).bonus) triggered(state, e.source);
      else if (e.kind === 'straight-shooter' && hasStraightRun(state.combo, BALANCE.straightRun)) triggered(state, e.source);
    }
  }
  if (state.rules.comboEffects.some(e => e.kind === 'loaded-dice') && state.combo.length >= 2) {
    if (!state.relicState.loadedDice && s > 0) triggered(state, 'loaded-dice');
    state.relicState.loadedDice = 1;
  }
  if (state.rules.spareChange && state.combo.length >= BALANCE.spareChangeMinCombo) {
    state.moneyEarned += 1;
    triggered(state, 'spare-change');
  }
  state.roundScore += s;
  state.lastBanked = s;
  state.bankedCombos.push({ cards: state.combo.length, score: s });
  state.spent.push(...state.combo);
}

// ---------------------------------------------------------------- matching

/** effective match reach: 1 + Double Agent(+1) + Bridge on either card(+1) + Leap(+2) */
export function matchReach(rules: RoundRules, a: Card, b: Card, leapActive = false): number {
  return 1
    + (rules.matchTwo ? 1 : 0)
    + (a.modifier === 'bridge' || b.modifier === 'bridge' ? 1 : 0)
    + (leapActive ? 2 : 0);
}

export function cardsMatch(rules: RoundRules, a: Card, b: Card, leapActive = false): boolean {
  if (a.rank === 'joker' || b.rank === 'joker') return true;
  const ra = a.rank as number, rb = b.rank as number;
  const d = Math.min(Math.abs(ra - rb), rules.wrapAround ? 13 - Math.abs(ra - rb) : 99);
  if (d === 0) return rules.allowSameRank;
  return d <= matchReach(rules, a, b, leapActive);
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
  if (!cardsMatch(state.rules, active, col[col.length - 1], state.leapActive)) return false;
  if (state.rules.stickyFingers && state.cardsPlayed === 0) {
    return columnIndex === leftmostValid(state);
  }
  return true;
}

function leftmostValid(state: RoundState): number {
  const active = activeCard(state);
  for (let i = 0; i < state.columns.length; i++) {
    const col = state.columns[i];
    if (col.length && active && cardsMatch(state.rules, active, col[col.length - 1], state.leapActive)) return i;
  }
  return -1;
}

export function validMoves(state: RoundState): number[] {
  const out: number[] = [];
  for (let i = 0; i < state.columns.length; i++) {
    if (isValidMove(state, i)) out.push(i);
  }
  return out;
}

// ---------------------------------------------------------------- internals

/** The single path for a card leaving a column — fires first-clear hooks. */
function takeFromColumn(state: RoundState, columnIndex: number): Card {
  const card = state.columns[columnIndex].pop()!;
  state.cardsPlayed += 1;
  if (state.columns[columnIndex].length === 0) {
    if (!state.columnsCleared[columnIndex]) state.columnsCleared[columnIndex] = true;
    // column-emptied relics fire left-to-right in relic order; fill effects
    // only fire while the column is still empty when their turn comes.
    for (const e of state.rules.columnEmptiedEffects) {
      const flag = `${e.kind}${columnIndex}`;
      if (state.relicState[flag]) continue;
      if (e.kind === 'sweeper') {
        state.relicState[flag] = 1;
        state.moneyEarned += BALANCE.sweeperPerColumn;
        triggered(state, e.source);
      } else if (e.kind === 'infinite-loop' && state.columns[columnIndex].length === 0 && state.stock.length) {
        state.relicState[flag] = 1;
        state.columns[columnIndex].push(state.stock.shift()!);
        triggered(state, e.source);
      } else if (e.kind === 'jokers-wild' && state.columns[columnIndex].length === 0) {
        state.relicState[flag] = 1;
        state.columns[columnIndex].push(makeJoker());
        state.relicState.jokersWild = (state.relicState.jokersWild ?? 0) + 1;
        triggered(state, e.source);
      }
    }
  }
  return card;
}

function onCardPlayed(state: RoundState, card: Card, columnIndex: number) {
  if (card.modifier === 'gold') state.moneyEarned += BALANCE.goldCardMoney;
  if (card.modifier === 'clock' && state.spent.length) {
    const i = Math.floor(nextFloat(state.rng) * state.spent.length);
    state.stock.unshift(state.spent.splice(i, 1)[0]);
  }
  if (state.rules.pitBoss && state.cardsPlayed % state.rules.pitBoss === 0 && state.stock.length) {
    const c = nextInt(state.rng, 0, state.columns.length - 1);
    state.columns[c].push(state.stock.shift()!);
  }
  void columnIndex;
}

function applyComboCard(state: RoundState, card: Card) {
  state.combo.push(card);
  state.leapActive = false;
  if (state.rules.maxComboLength !== null && state.combo.length >= state.rules.maxComboLength) {
    bankCombo(state);
    state.combo = [card];
  }
}

/** Bottomless Deck: refill the stock once when it empties. */
function maybeRefill(state: RoundState) {
  if (state.stock.length === 0 && state.rules.bottomless && !state.relicState.bottomless) {
    state.relicState.bottomless = 1;
    for (let i = 0; i < BALANCE.bottomlessRefill; i++) state.stock.push(makePlainCard(state.rng));
    triggered(state, 'bottomless');
  }
}

/** Dealer: swap rules when the stock passes a phase threshold. */
function maybePhase(state: RoundState) {
  const phases = state.rules.phases;
  if (!phases || !state.rules.phaseTwists) return;
  const fracs = BALANCE.dealerPhaseStockFractions;
  while (state.phaseIndex + 1 < phases.length
    && state.stock.length <= Math.floor(fracs[state.phaseIndex] * state.startingStock)) {
    state.phaseIndex += 1;
    const next = phases[state.phaseIndex];
    const twists = state.rules.phaseTwists;
    state.rules = { ...next, phases, phaseTwists: twists };
    state.flash = `Phase ${state.phaseIndex + 1}/${phases.length}: ${twists![state.phaseIndex]}`;
  }
}

/** End-of-round scoring: Echo → Cracked Mirror → Golden Ticket. Runs once. */
export function applyEndOfRound(state: RoundState) {
  if (state.over) return;
  bankCombo(state);
  const best = Math.max(0, ...state.bankedCombos.map(b => b.score));
  for (const e of state.rules.endOfRoundEffects) {
    if (e.kind === 'echo' && best > 0) { state.roundScore += best; triggered(state, e.source); }
    else if (e.kind === 'cracked-mirror' && best > 0) { state.roundScore -= Math.floor(best / 2); triggered(state, e.source); }
    else if (e.kind === 'golden-ticket' && state.columns.every(c => c.length === 0)) {
      state.roundScore = Math.floor(state.roundScore * 1.5);
      triggered(state, e.source);
    }
  }
  state.over = true;
}

function checkOver(state: RoundState) {
  maybeRefill(state);
  maybePhase(state);
  if (isRoundOver(state)) applyEndOfRound(state);
}

// ---------------------------------------------------------------- triggers

/** Begin an action: bump the sequence and clear last action's triggers. */
function beginAction(state: RoundState) {
  state.actionSeq += 1;
  state.triggers = [];
  state.flash = null;
}
function triggered(state: RoundState, relicId: string) {
  if (!state.triggers.includes(relicId)) state.triggers.push(relicId);
}

// ---------------------------------------------------------------- actions

export function playColumn(state: RoundState, columnIndex: number): boolean {
  beginAction(state);
  if (!isValidMove(state, columnIndex)) return false;
  const card = takeFromColumn(state, columnIndex);
  onCardPlayed(state, card, columnIndex);
  if (state.rules.isDisabled(card, columnIndex)) {
    bankCombo(state);
    state.combo = [card];
  } else {
    applyComboCard(state, card);
  }
  if (state.rules.luckySeven && card.rank === 7) {
    triggered(state, 'lucky-seven');
    while (state.columns[columnIndex].length > 0) {
      const next = takeFromColumn(state, columnIndex);
      if (state.rules.isDisabled(next, columnIndex)) {
        bankCombo(state);
        state.combo = [next];
        break;
      }
      applyComboCard(state, next);
      onCardPlayed(state, next, columnIndex);
      if (next.rank !== 7) break;
    }
  }
  checkOver(state);
  return true;
}

export function draw(state: RoundState): boolean {
  beginAction(state);
  maybeRefill(state);
  if (state.over || state.stock.length === 0) return false;
  let keepCombo = false;
  if (state.rules.secondWind && !state.relicState.secondWind) {
    keepCombo = true;
    state.relicState.secondWind = 1;
    state.flash = 'Second Wind!';
    triggered(state, 'second-wind');
  } else if (state.rules.gamblersCoin && nextFloat(state.rng) < BALANCE.gamblersCoinChance) {
    keepCombo = true;
    state.flash = 'Coin!';
    triggered(state, 'gamblers-coin');
  }
  if (!keepCombo) bankCombo(state);
  state.drawsMade += 1;
  drawCards(state, keepCombo);
  if (state.rules.croupier && state.drawsMade % state.rules.croupier === 0 && state.stock.length) {
    const c = nextInt(state.rng, 0, state.columns.length - 1);
    state.columns[c].push(state.stock.shift()!);
  }
  checkOver(state);
  return true;
}

export function isRoundOver(state: RoundState): boolean {
  if (state.over) return true;
  if (state.columns.every(c => c.length === 0)) return true;
  if (state.stock.length === 0 && validMoves(state).length === 0) return true;
  return false;
}

export function finishRound(state: RoundState, moneyHeld = 0): RoundResult {
  if (!state.over && isRoundOver(state)) applyEndOfRound(state);
  const perStock = state.rules.midas ? BALANCE.midasPerStockCard : BALANCE.rewardPerStockCard;
  let reward = state.stock.length * perStock + state.moneyEarned;
  if (state.rules.piggyBank) {
    reward += Math.min(BALANCE.piggyBankMax, Math.floor(moneyHeld / BALANCE.piggyBankPer));
  }
  if (state.rules.practice) {
    reward += Math.floor(state.roundScore / BALANCE.practiceScoreDivisor);
    return {
      score: state.roundScore, target: 0, success: true,
      stockLeft: state.stock.length, reward,
      winBonus: 0, miniboss: false,
    };
  }
  const success = state.roundScore >= state.rules.targetScore;
  const winBonus = state.rules.winBonus ?? BALANCE.roundWinBonus;
  reward += success ? winBonus : 0;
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

export function columnVisibleCount(state: RoundState, columnIndex: number): number {
  const depth = state.rules.visibleDepth[columnIndex];
  return Math.min(depth, state.columns[columnIndex].length);
}

export function isCardFaceDown(state: RoundState, card: Card, columnIndex: number, isTop: boolean): boolean {
  if (isTop) return false;
  const col = state.columns[columnIndex];
  const idx = col.indexOf(card);
  if (state.hiddenCardIds.includes(card.id)) return true;
  return col.length - 1 - idx >= columnVisibleCount(state, columnIndex);
}

// ---------------------------------------------------------------- consumables
// Pure engine functions; each returns false when it can't be used.

/** Whether a consumable would do anything right now (UI disable + reason). */
export function canUseConsumable(state: RoundState, id: ConsumableId): { ok: boolean; reason?: string } {
  if (state.over) return { ok: false, reason: 'Round is over' };
  switch (id) {
    case 'shuffle':
      return state.columns.some(c => c.length >= 2)
        ? { ok: true } : { ok: false, reason: 'No column has 2+ cards' };
    case 'free-draw':
      return state.stock.length > 0 ? { ok: true } : { ok: false, reason: 'Draw pile is empty' };
    case 'joker-infusion':
      return { ok: true };
    case 'step': {
      const a = activeCard(state);
      return a && a.rank !== 'joker'
        ? { ok: true } : { ok: false, reason: 'Active card is a Joker' };
    }
    case 'leap':
      return state.leapActive ? { ok: false, reason: 'Already active' } : { ok: true };
    case 'refill': {
      if (state.stock.length === 0) return { ok: false, reason: 'Draw pile is empty' };
      return state.columns.some(c => c.length === 0) || state.columns.length < 6
        ? { ok: true } : { ok: false, reason: 'No empty column' };
    }
  }
}

export function useShuffle(state: RoundState, columnIndex: number): boolean {
  beginAction(state);
  const col = state.columns[columnIndex];
  if (state.over || !col || col.length < 2) return false;
  shuffle(state.rng, col);
  return true;
}

/** Free Draw: the drawn card joins the combo (Second Wind behaviour). */
export function useFreeDraw(state: RoundState): boolean {
  beginAction(state);
  maybeRefill(state);
  if (state.over || state.stock.length === 0) return false;
  const card = state.stock.shift()!;
  applyComboCard(state, card);
  checkOver(state);
  return true;
}

export function useJokerInfusion(state: RoundState): boolean {
  beginAction(state);
  if (state.over) return false;
  applyComboCard(state, makeJoker());
  checkOver(state);
  return true;
}

/** Step: fresh card of the active card's suit at active±1 (wrapping). */
export function useStep(state: RoundState, dir: 1 | -1): boolean {
  beginAction(state);
  const active = activeCard(state);
  if (state.over || !active || active.rank === 'joker') return false;
  const r = ((active.rank - 1 + dir) % 13 + 13) % 13 + 1;
  applyComboCard(state, { id: Math.floor(nextFloat(state.rng) * -2147483648) - state.cardsPlayed - 1, rank: r, suit: active.suit });
  checkOver(state);
  return true;
}

export function useLeap(state: RoundState): boolean {
  beginAction(state);
  if (state.over || state.leapActive) return false;
  state.leapActive = true;
  return true;
}

/** Refill: every empty column gets a stock card; then new columns up to 6 total. */
export function useRefill(state: RoundState): boolean {
  beginAction(state);
  if (state.over || state.stock.length === 0) return false;
  if (!state.columns.some(c => c.length === 0) && state.columns.length >= 6) return false;
  let used = false;
  for (let i = 0; i < state.columns.length && state.stock.length; i++) {
    if (state.columns[i].length === 0) {
      state.columns[i].push(state.stock.shift()!);
      used = true;
    }
  }
  while (state.columns.length < 6 && state.stock.length) {
    state.columns.push([state.stock.shift()!]);
    state.columnsCleared.push(false);
    state.rules.visibleDepth.push(Infinity);
    used = true;
  }
  checkOver(state);
  return used;
}
