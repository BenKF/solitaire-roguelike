import { BALANCE } from './balance';
import type { Card } from './types';
import type { Relic } from './relics';
import type { MapNode } from './map';

export interface RoundRules {
  columns: number;
  wrapAround: boolean;
  allowSameRank: boolean;
  highlightValid: boolean;
  /** per-column count of visible (face-up) cards from the top; Infinity = all */
  visibleDepth: number[];
  isDisabled: (card: Card, columnIndex: number | null) => boolean;
  /** rank points incl. suit relic bonus and face-card-worth-1 */
  cardPoints: (card: Card) => number;
  cardMultBonus: (card: Card) => number;
  cardPointBonus: (card: Card) => number;
  maxComboLength: number | null;
  drawCount: number;
  luckySeven: boolean;
  targetScore: number;
  /** win bonus (£) and whether this is a mini-boss round (relic reward) */
  winBonus: number;
  miniboss: boolean;
  /** index of a fully-disabled / blind column for UI hints */
  disabledColumn: number | null;
  blindColumn: number | null;
}

export interface RunRulesInput {
  relics: string[]; // relic ids
  seed: number;
}

export function targetFor(globalFloorIndex: number, kind: 'round' | 'miniboss' | 'boss', bossId?: string): number {
  let t = BALANCE.targetBase * Math.pow(BALANCE.targetGrowth, globalFloorIndex);
  if (bossId === 'whale') t *= BALANCE.whaleTargetMult;
  else if (kind === 'boss') t *= BALANCE.bossTargetMult;
  else if (kind === 'miniboss') t *= BALANCE.minibossTargetMult;
  return Math.round(t);
}

/** Deterministic per-node shuffle for picking disabled/blind columns. */
function nodeRand(seed: number): number {
  let x = seed >>> 0;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

/** Compute all round rules ONCE per round from relics + node modifier. */
export function computeRoundRules(run: RunRulesInput, node: MapNode): RoundRules {
  const has = (id: string) => run.relics.includes(id);
  const mod = node.modifier;
  let columns = BALANCE.columns;
  if (has('extra-column')) columns += 1;
  if (mod === 'narrow-table') columns -= 1;

  const visibleDepth = new Array<number>(columns).fill(Infinity);
  let disabledColumn: number | null = null;
  let blindColumn: number | null = null;
  if (mod === 'mist') visibleDepth.fill(BALANCE.mistVisibleDepth);
  if (mod === 'fog') visibleDepth.fill(BALANCE.fogVisibleDepth);
  if (mod === 'shackle') {
    disabledColumn = Math.floor(nodeRand(run.seed * 31 + node.floor * 7 + 1) * columns);
  }
  if (mod === 'blind-column') {
    blindColumn = Math.floor(nodeRand(run.seed * 17 + node.floor * 13 + 5) * columns);
    visibleDepth[blindColumn] = 1;
  }

  const suitBonus = new Map<string, number>();
  for (const id of run.relics) {
    const relic = id.startsWith('suit-') ? id.slice(5) : null;
    if (relic) suitBonus.set(relic, 5);
  }
  const paperCrowns = has('paper-crowns');
  const unluckySevens = mod === 'unlucky-sevens';
  const rustyOnes = has('rusty-ones');

  return {
    columns,
    wrapAround: true,
    allowSameRank: has('mirror'),
    highlightValid: has('lantern'),
    visibleDepth,
    isDisabled: (card, columnIndex) => {
      if (columnIndex !== null && columnIndex === disabledColumn) return true;
      if (unluckySevens && card.rank === 7) return true;
      if (rustyOnes && card.rank === 1) return true;
      return false;
    },
    cardPoints: (card) => {
      if (card.rank === 'joker') return 0;
      let p: number = card.rank;
      if (paperCrowns && card.rank >= 11) p = 1;
      return p + (suitBonus.get(card.suit) ?? 0);
    },
    cardMultBonus: (card) => (card.modifier === 'mult2' ? 2 : 0),
    cardPointBonus: (card) => (card.modifier === 'points10' ? 10 : 0),
    maxComboLength: has('short-fuse') ? BALANCE.shortFuseMaxCombo : null,
    drawCount: mod === 'double-down' ? 2 : 1,
    luckySeven: has('lucky-seven'),
    winBonus: node.type === 'miniboss' ? BALANCE.minibossWinBonus : node.type === 'boss' ? BALANCE.bossWinBonus : BALANCE.roundWinBonus,
    miniboss: node.type === 'miniboss',
    targetScore: targetFor(node.globalIndex, node.type === 'round' ? 'round' : node.type === 'miniboss' ? 'miniboss' : 'boss', node.bossId),
    disabledColumn,
    blindColumn,
  };
}
export type { Relic };
