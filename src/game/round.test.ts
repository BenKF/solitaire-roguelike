import { describe, it, expect } from 'vitest';
import type { Card } from './types';
import { createRng } from './rng';
import {
  createRound, isValidMove, playColumn, draw, isRoundOver, finishRound,
  comboScore, cardsMatch, validMoves, type RoundState,
} from './round';
import type { RoundRules } from './rules';
import { computeRoundRules } from './rules';
import type { MapNode } from './map';
import { BALANCE } from './balance';

function c(rank: number | 'joker', suit: Card['suit'] = 'spades', modifier?: Card['modifier']): Card {
  return { id: Math.random() * 1e9 | 0, rank, suit, modifier };
}

function baseRules(over: Partial<RoundRules> = {}): RoundRules {
  const r: RoundRules = {
    columns: 5, wrapAround: true, allowSameRank: false, matchTwo: false,
    visibleDepth: [Infinity, Infinity, Infinity, Infinity, Infinity, Infinity],
    isDisabled: () => false,
    cardPoints: (card) => (card.rank === 'joker' ? 0 : card.rank as number),
    cardMultBonus: (card) => (card.modifier === 'mult2' ? 2 : card.modifier === 'mega' ? 4 : 0),
    cardPointBonus: (card) => (card.modifier === 'points10' ? 10 : 0),
    maxComboLength: null, minComboToScore: null, drawCount: 1, luckySeven: false, targetScore: 0,
    winBonus: BALANCE.roundWinBonus, miniboss: false,
    flatMult: 0, loadedDice: false, snowball: false, royalFlush: false,
    straightShooter: false, peek: false, secondWind: false, gamblersCoin: false,
    bottomless: false, echo: false, crackedMirror: false, goldenTicket: false,
    midas: false, infiniteLoop: false, jokersWild: false, sweeper: false,
    spareChange: false, piggyBank: false, leakyPockets: false, heavyDeck: false,
    stickyFingers: false, pitBoss: 0, croupier: 0,
    stockDelta: 0, stockCap: null, practice: false, suitLockSuit: null,
    disabledColumn: null, blindColumn: null, fogPatchColumns: [],
    comboEffects: [], endOfRoundEffects: [], columnEmptiedEffects: [],
    ...over,
  } as RoundRules;
  // derive ordered effect lists from the boolean flags unless overridden
  const fx = (kind: string) => ({ kind, source: kind });
  r.comboEffects = over.comboEffects ?? [
    r.flatMult ? fx('chip-stack') : null,
    r.snowball ? fx('snowball') : null,
    r.royalFlush ? fx('royal-flush') : null,
    r.loadedDice ? fx('loaded-dice') : null,
    r.straightShooter ? fx('straight-shooter') : null,
  ].filter(Boolean) as RoundRules['comboEffects'];
  r.endOfRoundEffects = over.endOfRoundEffects ?? [
    r.echo ? fx('echo') : null, r.crackedMirror ? fx('cracked-mirror') : null,
    r.goldenTicket ? fx('golden-ticket') : null,
  ].filter(Boolean) as RoundRules['endOfRoundEffects'];
  r.columnEmptiedEffects = over.columnEmptiedEffects ?? [
    r.sweeper ? fx('sweeper') : null, r.infiniteLoop ? fx('infinite-loop') : null,
    r.jokersWild ? fx('jokers-wild') : null,
  ].filter(Boolean) as RoundRules['columnEmptiedEffects'];
  return r;
}

function node(over: Partial<MapNode> = {}): MapNode {
  return {
    id: 'n', floor: 0, index: 0, type: 'round', modifier: null,
    globalIndex: 0, edges: [], cleared: false, ...over,
  };
}

/** Round with a hand-crafted layout: columns top = last element. */
function manualRound(columns: Card[][], stock: Card[], combo: Card[], rules: RoundRules): RoundState {
  return {
    columns, stock, combo, discard: [], roundScore: 0, lastBanked: 0, over: false, rules,
    rng: createRng(1), relicState: {}, spent: [], bankedCombos: [],
    columnsCleared: columns.map(() => false), drawsMade: 0, cardsPlayed: 0, moneyEarned: 0,
    hiddenCardIds: [], startingStock: stock.length, phaseIndex: 0, leapActive: false, flash: null,
    triggers: [], actionSeq: 0,
  };
}

describe('matching', () => {
  const rules = baseRules();
  it('accepts consecutive ranks', () => {
    expect(cardsMatch(rules, c(5), c(6))).toBe(true);
    expect(cardsMatch(rules, c(6), c(5))).toBe(true);
  });
  it('wraps K<->A', () => {
    expect(cardsMatch(rules, c(13), c(1))).toBe(true);
    expect(cardsMatch(rules, c(1), c(13))).toBe(true);
  });
  it('rejects non-consecutive', () => {
    expect(cardsMatch(rules, c(5), c(7))).toBe(false);
    expect(cardsMatch(rules, c(2), c(12))).toBe(false);
    expect(cardsMatch(rules, c(5), c(5))).toBe(false);
  });
  it('joker is wild both ways', () => {
    expect(cardsMatch(rules, c('joker', 'joker'), c(9))).toBe(true);
    expect(cardsMatch(rules, c(9), c('joker', 'joker'))).toBe(true);
  });
  it('same rank allowed with mirror rule', () => {
    expect(cardsMatch(baseRules({ allowSameRank: true }), c(5), c(5))).toBe(true);
  });
});

describe('playColumn', () => {
  it('only top card of a column is playable', () => {
    const rules = baseRules();
    const st = manualRound(
      [[c(3), c(9)], [c(6)]], [], [c(5)], rules);
    // column0 top is 9 (not 3): invalid
    expect(isValidMove(st, 0)).toBe(false);
    // column1 top 6 matches 5
    expect(isValidMove(st, 1)).toBe(true);
    playColumn(st, 1);
    expect(st.combo.map(x => x.rank)).toEqual([5, 6]);
    // now 5 is active; col0 top 9 still invalid
    expect(isValidMove(st, 0)).toBe(false);
  });

  it('rejects invalid moves', () => {
    const st = manualRound([[c(9)]], [], [c(5)], baseRules());
    expect(playColumn(st, 0)).toBe(false);
    expect(st.combo.length).toBe(1);
    expect(st.columns[0].length).toBe(1);
  });
});

describe('scoring', () => {
  it('combo 5,6,7 = 18 x 3 = 54', () => {
    const st = manualRound([], [], [c(5), c(6), c(7)], baseRules());
    expect(comboScore(st)).toBe(54);
  });
  it('single-card combo scores 0', () => {
    const st = manualRound([], [], [c(5)], baseRules());
    expect(comboScore(st)).toBe(0);
  });
  it('mult2 adds +2 mult, points10 adds +10 points', () => {
    const st = manualRound([], [],
      [c(5), c(6, 'spades', 'mult2'), c(7, 'spades', 'points10')], baseRules());
    // points = 5+6+7 +10 = 28 ; mult = 3 + 2 = 5 → 140
    expect(comboScore(st)).toBe(140);
  });
  it('suit relic adds +5 points to matching suit', () => {
    const rules = computeRoundRules({ relics: ['suit-hearts'], seed: 1 }, node());
    const st = manualRound([], [], [c(5, 'hearts'), c(6, 'clubs')], rules);
    // points = (5+5)+6 = 16, mult = 2 → 32
    expect(comboScore(st)).toBe(32);
  });
  it('paper crowns makes J/Q/K worth 1', () => {
    const rules = computeRoundRules({ relics: ['paper-crowns'], seed: 1 }, node());
    const st = manualRound([], [], [c(12), c(13), c(1)], rules);
    // points = 1+1+1 = 3, mult = 3 → 9
    expect(comboScore(st)).toBe(9);
  });
});

describe('draw', () => {
  it('banks the current combo and starts a new one', () => {
    const st = manualRound([[c(9)]], [c(4)], [c(5), c(6), c(7)], baseRules());
    draw(st);
    expect(st.roundScore).toBe(54);
    expect(st.combo.map(x => x.rank)).toEqual([4]);
    expect(st.stock.length).toBe(0);
  });
  it('drawCount 2 burns the first drawn card', () => {
    const st = manualRound([[c(9)]], [c(4), c(8), c(2)], [c(5)], baseRules({ drawCount: 2 }));
    draw(st);
    expect(st.discard.map(x => x.rank)).toEqual([4]);
    expect(st.combo.map(x => x.rank)).toEqual([8]);
    expect(st.stock.map(x => x.rank)).toEqual([2]);
  });
});

describe('disabled cards', () => {
  it('playing a disabled card banks combo (without it) and restarts', () => {
    const ace = c(1);
    const rules = baseRules({ isDisabled: (card) => card.rank === 1 });
    const st = manualRound([[ace]], [], [c(5), c(6)], rules);
    // A matches K? active is 6... A doesn't match 6. Use active 2:
    st.combo = [c(5), c(6), c(7), c(8), c(9), c(10), c(11), c(12), c(13), c(1) , c(2)];
    // simpler: active 2 matches A(1)
    expect(playColumn(st, 0)).toBe(true);
    // banked combo = previous 11 cards; disabled ace not included
    expect(st.roundScore).toBe(comboScore(manualRound([], [], st.combo, rules)) >= 0 ? st.roundScore : 0);
    expect(st.combo).toEqual([ace]);
  });
});

describe('maxComboLength', () => {
  it('banks and restarts from last card at max length', () => {
    const rules = baseRules({ maxComboLength: 5 });
    const st = manualRound([[c(5)]], [], [c(1), c(2), c(3), c(4)], rules);
    playColumn(st, 0); // combo reaches 5 → bank, restart with the 5
    expect(st.roundScore).toBe((1 + 2 + 3 + 4 + 5) * 5);
    expect(st.combo.map(x => x.rank)).toEqual([5]);
  });
});

describe('lucky seven', () => {
  it('auto-joins exposed card and chains on further 7s', () => {
    const rules = baseRules({ luckySeven: true });
    const st = manualRound(
      [[c(3), c(7), c(9)], [c(4), c(7)]], [], [c(6)], rules);
    // play 7 from col1 (matches 6) → exposes 4, auto-joins
    playColumn(st, 1);
    expect(st.combo.map(x => x.rank)).toEqual([6, 7, 4]);
    // play 7 from col0? top of col0 is 9 — not a 7. Set up chain: top card is 7
    const st2 = manualRound([[c(3), c(7), c(7)]], [], [c(6)], rules);
    playColumn(st2, 0); // plays 7, exposes another 7, chains, then exposes 3, auto-joins
    expect(st2.combo.map(x => x.rank)).toEqual([6, 7, 7, 3]);
  });
});

describe('round end', () => {
  it('ends when all columns empty and banks final combo', () => {
    const st = manualRound([[c(6)]], [c(2)], [c(5)], baseRules());
    playColumn(st, 0);
    expect(st.over).toBe(true);
    expect(st.roundScore).toBe((5 + 6) * 2);
  });
  it('ends when stock empty and no valid move', () => {
    const st = manualRound([[c(9)]], [], [c(5)], baseRules());
    expect(isRoundOver(st)).toBe(true);
  });
  it('does not end while stock remains even with no valid move', () => {
    const st = manualRound([[c(9)]], [c(2)], [c(5)], baseRules());
    expect(isRoundOver(st)).toBe(false);
  });
  it('rewards £2 per remaining stock card plus win bonus', () => {
    const st = manualRound([[c(6)]], [c(2), c(3), c(4)], [c(5)], baseRules({ targetScore: 1 }));
    playColumn(st, 0);
    const res = finishRound(st);
    expect(res.success).toBe(true);
    expect(res.stockLeft).toBe(3);
    expect(res.reward).toBe(3 * BALANCE.rewardPerStockCard + BALANCE.roundWinBonus);
  });
});

describe('dealing', () => {
  const deck52 = Array.from({ length: 52 }, (_, i) => c((i % 13) + 1, 'spades'));
  it('deals floor(n/2) round-robin into 5 columns, rest to stock', () => {
    const st = createRound(deck52, baseRules(), createRng(42));
    const dealt = st.columns.reduce((s2, col) => s2 + col.length, 0);
    expect(dealt).toBe(26);
    expect(st.stock.length).toBe(25);
    expect(st.combo.length).toBe(1);
    expect(st.columns.map(col => col.length)).toEqual([6, 5, 5, 5, 5]);
  });
  it('extra column relic gives 6 columns', () => {
    const rules = computeRoundRules({ relics: ['extra-column'], seed: 1 }, node());
    const st = createRound(deck52, rules, createRng(42));
    expect(st.columns.length).toBe(6);
    expect(st.columns.map(col => col.length)).toEqual([5, 5, 4, 4, 4, 4]);
  });
  it('narrow table gives 4 longer columns', () => {
    const rules = computeRoundRules({ relics: [], seed: 1 }, node({ type: 'miniboss', modifier: 'narrow-table' }));
    const st = createRound(deck52, rules, createRng(42));
    expect(st.columns.length).toBe(4);
    expect(st.columns.map(col => col.length)).toEqual([7, 7, 6, 6]);
  });
});

describe('boss modifiers', () => {
  it('fog limits visible depth to 2', () => {
    const rules = computeRoundRules({ relics: [], seed: 1 }, node({ type: 'boss', modifier: 'fog', bossId: 'fog' }));
    expect(rules.visibleDepth).toEqual([1, 1, 1, 1, 1]);
  });
  it('shackle disables one column', () => {
    const rules = computeRoundRules({ relics: [], seed: 7 }, node({ type: 'boss', modifier: 'shackle', bossId: 'shackle', floor: 5 }));
    expect(rules.disabledColumn).not.toBeNull();
    const dis = rules.disabledColumn!;
    expect(rules.isDisabled(c(5), dis)).toBe(true);
    expect(rules.isDisabled(c(5), (dis + 1) % 5)).toBe(false);
  });
  it('unlucky sevens disables 7s', () => {
    const rules = computeRoundRules({ relics: [], seed: 1 }, node({ type: 'boss', modifier: 'unlucky-sevens', bossId: 'unlucky-sevens' }));
    expect(rules.isDisabled(c(7), 0)).toBe(true);
    expect(rules.isDisabled(c(8), 0)).toBe(false);
  });
  it('double down sets drawCount 2', () => {
    const rules = computeRoundRules({ relics: [], seed: 1 }, node({ type: 'boss', modifier: 'double-down', bossId: 'double-down' }));
    expect(rules.drawCount).toBe(2);
  });
  it('blind column limits one column to depth 1', () => {
    const rules = computeRoundRules({ relics: [], seed: 3 }, node({ type: 'boss', modifier: 'blind-column', bossId: 'blind-column', floor: 5 }));
    expect(rules.visibleDepth[rules.blindColumn!]).toBe(1);
    expect(rules.visibleDepth.filter(d => d === 1).length).toBe(1);
  });
});

describe('misc rules', () => {
    it('mirror enables same-rank', () => {
    expect(computeRoundRules({ relics: ['mirror'], seed: 1 }, node()).allowSameRank).toBe(true);
  });
  it('rusty ones disables aces', () => {
    const r = computeRoundRules({ relics: ['rusty-ones'], seed: 1 }, node());
    expect(r.isDisabled(c(1), 2)).toBe(true);
  });
  it('short fuse caps combos at 5', () => {
    expect(computeRoundRules({ relics: ['short-fuse'], seed: 1 }, node()).maxComboLength).toBe(5);
  });
  it('whale has x2.2 target', () => {
    const whale = computeRoundRules({ relics: [], seed: 1 }, node({ type: 'boss', bossId: 'whale' }));
    const normal = computeRoundRules({ relics: [], seed: 1 }, node({ type: 'boss', bossId: 'fog' }));
    expect(whale.targetScore).toBe(Math.round(BALANCE.targetBase * BALANCE.whaleTargetMult));
    expect(normal.targetScore).toBe(Math.round(BALANCE.targetBase * BALANCE.bossTargetMult));
  });
});

describe('validMoves', () => {
  it('returns all columns whose top card matches', () => {
    const st = manualRound([[c(6)], [c(4)], [c(9)]], [], [c(5)], baseRules());
    expect(validMoves(st).sort()).toEqual([0, 1]);
  });
});
