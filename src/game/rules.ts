import { BALANCE } from './balance';
import type { Card, Suit } from './types';
import { SUITS } from './types';
import type { MapNode, NodeModifier } from './map';

export interface RoundRules {
  columns: number;
  wrapAround: boolean;
  allowSameRank: boolean;
  /** ranks may also be ±2 apart (Double Agent) */
  matchTwo: boolean;
  /** ordered relic effects (run.relics order); `source` = relic id for triggers */
  comboEffects: { kind: string; source: string }[];
  endOfRoundEffects: { kind: string; source: string }[];
  columnEmptiedEffects: { kind: string; source: string }[];
  /** per-column count of visible (face-up) cards from the top; Infinity = all */
  visibleDepth: number[];
  isDisabled: (card: Card, columnIndex: number | null) => boolean;
  /** rank points incl. suit relic bonus, face values, low roller, even/odd, wildsuit */
  cardPoints: (card: Card) => number;
  cardMultBonus: (card: Card) => number;
  cardPointBonus: (card: Card) => number;
  maxComboLength: number | null;
  /** minimum combo size that may score (High Stakes); null = none */
  minComboToScore: number | null;
  drawCount: number;
  luckySeven: boolean;
  targetScore: number;
  winBonus: number;
  miniboss: boolean;
  /** flat +Mult per combo (Chip Stack) */
  flatMult: number;
  loadedDice: boolean;
  snowball: boolean;
  royalFlush: boolean;
  straightShooter: boolean;
  peek: boolean;
  secondWind: boolean;
  gamblersCoin: boolean;
  bottomless: boolean;
  echo: boolean;
  crackedMirror: boolean;
  goldenTicket: boolean;
  midas: boolean;
  infiniteLoop: boolean;
  jokersWild: boolean;
  sweeper: boolean;
  spareChange: boolean;
  piggyBank: boolean;
  leakyPockets: boolean;
  heavyDeck: boolean;
  stickyFingers: boolean;
  /** every N cards played, top stock card lands on a random column (Pit Boss) */
  pitBoss: number;
  /** every N draws, top stock card lands on a random column (Croupier) */
  croupier: number;
  /** stock adjustments at deal time */
  stockDelta: number;
  stockCap: number | null;
  /** practice round: no target, no life loss, no win bonus */
  practice: boolean;
  suitLockSuit: Suit | null;
  disabledColumn: number | null;
  blindColumn: number | null;
  fogPatchColumns: number[];
  /** dealer phases: swap rules at stock thresholds (non-cumulative) */
  phases?: RoundRules[];
  phaseTwists?: string[];
  phaseLabel?: string;
}

export interface RunRulesInput {
  relics: string[]; // relic ids
  seed: number;
}

export function targetFor(globalFloorIndex: number, kind: 'round' | 'miniboss' | 'boss' | 'practice', bossId?: string, houseEdge = false): number {
  let t = BALANCE.targetBase * Math.pow(BALANCE.targetGrowth, globalFloorIndex);
  if (bossId === 'whale') t *= BALANCE.whaleTargetMult;
  else if (bossId === 'dealer') t *= BALANCE.bossTargetMult * BALANCE.dealerTargetMult;
  else if (kind === 'boss') t *= BALANCE.bossTargetMult;
  else if (kind === 'miniboss') t *= BALANCE.minibossTargetMult;
  if (houseEdge) t *= BALANCE.houseEdgeTargetMult;
  return Math.round(t);
}

/** Deterministic per-node rand for picking disabled/blind columns, suits, twists. */
function nodeRand(seed: number): number {
  let x = seed >>> 0;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
function nodePick<T>(seed: number, arr: readonly T[]): T {
  return arr[Math.floor(nodeRand(seed) * arr.length)];
}

export const DEALER_TWISTS: { mod: NodeModifier; label: string }[] = [
  { mod: 'fog', label: 'Only the top card of each column is visible' },
  { mod: 'shackle', label: 'All cards in one column are disabled' },
  { mod: 'unlucky-sevens', label: 'All 7s are disabled' },
  { mod: 'suit-lock', label: 'A random suit is disabled' },
  { mod: 'royal-court', label: 'J, Q and K are disabled' },
  { mod: 'no-wrap', label: 'Kings and Aces do not wrap' },
  { mod: 'high-stakes', label: 'Combos under 3 cards score nothing' },
  { mod: 'time-bandit', label: 'Combos cap at 3 cards' },
  { mod: 'double-down', label: 'Every draw draws 2; the first is burned' },
];

/** Compute all round rules ONCE per round from relics + node modifier. */
export function computeRoundRules(run: RunRulesInput, node: MapNode, _phaseSeed = 0): RoundRules {
  const has = (id: string) => run.relics.includes(id);
  const seed = run.seed + _phaseSeed * 7919;
  const mod = node.modifier;
  let columns = BALANCE.columns;
  if (has('extra-column')) columns += 1;
  if (mod === 'narrow-table') columns -= 1;

  const visibleDepth = new Array<number>(columns).fill(Infinity);
  let disabledColumn: number | null = null;
  let blindColumn: number | null = null;
  const fogPatchColumns: number[] = [];
  if (mod === 'mist') visibleDepth.fill(BALANCE.mistVisibleDepth);
  if (mod === 'fog') visibleDepth.fill(BALANCE.fogVisibleDepth);
  if (mod === 'shackle') {
    disabledColumn = Math.floor(nodeRand(seed * 31 + node.floor * 7 + 1) * columns);
  }
  if (mod === 'blind-column') {
    blindColumn = Math.floor(nodeRand(seed * 17 + node.floor * 13 + 5) * columns);
    visibleDepth[blindColumn] = 1;
  }
  if (mod === 'fog-patch') {
    const chosen = new Set<number>();
    while (chosen.size < Math.min(BALANCE.fogPatchColumns, columns)) {
      chosen.add(Math.floor(nodeRand(seed * 43 + chosen.size * 101) * columns));
    }
    for (const ci of chosen) { visibleDepth[ci] = 1; fogPatchColumns.push(ci); }
  }

  const suitBonus = new Map<string, number>();
  let ownedSuitCount = 0;
  for (const id of run.relics) {
    const suit = id.startsWith('suit-') ? id.slice(5) : null;
    if (suit) { suitBonus.set(suit, BALANCE.suitRelicBonus); ownedSuitCount += 1; }
  }
  const paperCrowns = has('paper-crowns');
  const faceValue = has('face-value');
  const lowRoller = has('low-roller');
  const evenSteven = has('even-steven');
  const oddTodd = has('odd-todd');
  const unluckySevens = mod === 'unlucky-sevens';
  const rustyOnes = has('rusty-ones');
  const royalCourt = mod === 'royal-court';
  const suitLockSuit: Suit | null = mod === 'suit-lock' ? nodePick(seed * 7 + 3, SUITS) : null;
  const shackledIds = (node as { shackledIds?: number[] }).shackledIds;

  const houseEdge = has('house-edge');
  const dealer = node.bossId === 'dealer' && _phaseSeed === 0;

  const comboEffects: RoundRules['comboEffects'] = [];
  const endOfRoundEffects: RoundRules['endOfRoundEffects'] = [];
  const columnEmptiedEffects: RoundRules['columnEmptiedEffects'] = [];
  for (const id of run.relics) {
    if (['chip-stack', 'loaded-dice', 'snowball', 'royal-flush', 'straight-shooter'].includes(id))
      comboEffects.push({ kind: id, source: id });
    if (['echo', 'cracked-mirror', 'golden-ticket'].includes(id))
      endOfRoundEffects.push({ kind: id, source: id });
    if (['sweeper', 'infinite-loop', 'jokers-wild'].includes(id))
      columnEmptiedEffects.push({ kind: id, source: id });
  }

  const rules: RoundRules = {
    columns,
    wrapAround: mod !== 'no-wrap',
    allowSameRank: has('mirror'),
    matchTwo: has('double-agent'),
    comboEffects, endOfRoundEffects, columnEmptiedEffects,
    visibleDepth,
    isDisabled: (card, columnIndex) => {
      if (shackledIds?.includes(card.id)) return true;
      if (columnIndex !== null && columnIndex === disabledColumn) return true;
      if (unluckySevens && card.rank === 7) return true;
      if (rustyOnes && card.rank === 1) return true;
      if (royalCourt && card.rank !== 'joker' && card.rank >= 11) return true;
      if (suitLockSuit && card.suit === suitLockSuit && card.modifier !== 'wildsuit') return true;
      return false;
    },
    cardPoints: (card) => {
      if (card.rank === 'joker') return 0;
      let p: number = card.rank;
      if (paperCrowns && card.rank >= 11) p = 1;
      else if (faceValue && card.rank >= 11) p = BALANCE.faceValuePoints;
      if (lowRoller && card.rank <= BALANCE.lowRollerMaxRank) p *= 2;
      if (evenSteven && card.rank % 2 === 0) p += BALANCE.evenOddBonus;
      if (oddTodd && card.rank % 2 === 1) p += BALANCE.evenOddBonus;
      if (card.modifier === 'wildsuit') p += ownedSuitCount * BALANCE.suitRelicBonus;
      else p += suitBonus.get(card.suit) ?? 0;
      return p;
    },
    cardMultBonus: (card) => {
      if (card.modifier === 'mega') return BALANCE.megaMult;
      if (card.modifier === 'mult2') return BALANCE.mult2Mult;
      return 0;
    },
    cardPointBonus: (card) => (card.modifier === 'points10' ? BALANCE.points10Points : 0),
    maxComboLength: mod === 'time-bandit' ? BALANCE.timeBanditMaxCombo
      : has('short-fuse') ? BALANCE.shortFuseMaxCombo : null,
    minComboToScore: mod === 'high-stakes' ? BALANCE.highStakesMinCombo : null,
    drawCount: mod === 'double-down' ? 2 : 1,
    luckySeven: has('lucky-seven'),
    targetScore: targetFor(
      node.globalIndex,
      node.type === 'round' ? 'round' : node.type === 'miniboss' ? 'miniboss' : node.type === 'practice' ? 'practice' : 'boss',
      node.bossId, houseEdge,
    ),
    winBonus: node.type === 'miniboss' ? BALANCE.minibossWinBonus : BALANCE.roundWinBonus,
    miniboss: node.type === 'miniboss',
    flatMult: has('chip-stack') ? 1 : 0,
    loadedDice: has('loaded-dice'),
    snowball: has('snowball'),
    royalFlush: has('royal-flush'),
    straightShooter: has('straight-shooter'),
    peek: has('peek'),
    secondWind: has('second-wind'),
    gamblersCoin: has('gamblers-coin'),
    bottomless: has('bottomless'),
    echo: has('echo'),
    crackedMirror: has('cracked-mirror'),
    goldenTicket: has('golden-ticket'),
    midas: has('midas-touch'),
    infiniteLoop: has('infinite-loop'),
    jokersWild: has('jokers-wild'),
    sweeper: has('sweeper'),
    spareChange: has('spare-change'),
    piggyBank: has('piggy-bank'),
    leakyPockets: has('leaky-pockets'),
    heavyDeck: has('heavy-deck'),
    stickyFingers: has('sticky-fingers'),
    pitBoss: mod === 'pit-boss' ? BALANCE.pitBossEveryNCards : 0,
    croupier: mod === 'croupier' ? BALANCE.croupierEveryNDraws : 0,
    stockDelta: (has('pocket-watch') ? BALANCE.pocketWatchStockDelta : 0)
      + (mod === 'short-stack' ? BALANCE.shortStackStockDelta : 0),
    stockCap: mod === 'countdown' ? BALANCE.countdownStockCap : null,
    practice: node.type === 'practice',
    suitLockSuit,
    disabledColumn,
    blindColumn,
    fogPatchColumns,
  };

  if (dealer) {
    // pick 3 distinct twists deterministically from the seed
    const pool = [...DEALER_TWISTS];
    const picked: typeof DEALER_TWISTS = [];
    let s = seed * 97 + 11;
    while (picked.length < 3 && pool.length) {
      const i = Math.floor(nodeRand(s) * pool.length);
      picked.push(pool.splice(i, 1)[0]);
      s += 1013;
    }
    const dealerNode: MapNode = { ...node, modifier: null };
    rules.phases = picked.map((t, i) => {
      const ph = computeRoundRules(run, { ...dealerNode, modifier: t.mod }, i + 1);
      ph.phases = undefined;
      ph.phaseTwists = undefined;
      return ph;
    });
    rules.phaseTwists = picked.map(t => t.label);
    // phase 1 applies from the start
    const first = rules.phases[0];
    rules.phaseLabel = `Phase 1/3: ${picked[0].label}`;
    return { ...first, phases: rules.phases, phaseTwists: rules.phaseTwists, phaseLabel: rules.phaseLabel };
  }
  return rules;
}
export type { MapNode };
