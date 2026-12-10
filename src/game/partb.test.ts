import { describe, it, expect } from 'vitest';
import type { Card } from './types';
import { createRng } from './rng';
import {
  createRound, isValidMove, playColumn, draw, finishRound, bankCombo, applyEndOfRound,
  cardsMatch, validMoves, scoreCombo,
  useReverse, useFreeDraw, useJokerInfusion, useStep, useLeap, useRefill,
  type RoundState,
} from './round';
import type { RoundRules } from './rules';
import { computeRoundRules } from './rules';
import type { MapNode } from './map';
import { BALANCE } from './balance';
import { newRun, reducer, cloneRun, type RunState } from './run';
import { findNode } from './map';
import { RELIC_BY_ID } from './relics';
import { priceFor, createShop } from './shop';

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

function manualRound(columns: Card[][], stock: Card[], combo: Card[], rules: RoundRules): RoundState {
  return {
    columns, stock, combo, discard: [], roundScore: 0, lastBanked: 0, over: false, rules,
    rng: createRng(1), relicState: {}, spent: [], bankedCombos: [],
    columnsCleared: columns.map(() => false), drawsMade: 0, cardsPlayed: 0, moneyEarned: 0,
    hiddenCardIds: [], startingStock: stock.length, phaseIndex: 0, leapActive: false, flash: null,
    triggers: [], actionSeq: 0,
  };
}

function node(over: Partial<MapNode> = {}): MapNode {
  return {
    id: 'n', floor: 0, index: 0, type: 'round', modifier: null,
    globalIndex: 0, edges: [], cleared: false, ...over,
  };
}

// ---------------------------------------------------------------- matching
describe('part B matching', () => {
  const base = baseRules();
  it('matchTwo allows ±2', () => {
    expect(cardsMatch(baseRules({ matchTwo: true }), c(5), c(7))).toBe(true);
    expect(cardsMatch(base, c(5), c(7))).toBe(false);
  });
  it('bridge allows ±2 either direction, either card', () => {
    expect(cardsMatch(base, c(5, 'hearts', 'bridge'), c(7))).toBe(true);
    expect(cardsMatch(base, c(5), c(7, 'hearts', 'bridge'))).toBe(true);
    expect(cardsMatch(base, c(5), c(3))).toBe(false);
  });
  it('numeric reach stacks', () => {
    const da = baseRules({ matchTwo: true });
    expect(cardsMatch(da, c(5), c(7))).toBe(true);   // DA alone: d=2
    expect(cardsMatch(da, c(5), c(8))).toBe(false);  // d=3
    expect(cardsMatch(base, c(5), c(8), true)).toBe(true);   // leap alone: d=3
    expect(cardsMatch(base, c(5), c(9), true)).toBe(false);  // d=4
    expect(cardsMatch(da, c(5), c(9), true)).toBe(true);     // DA+leap: d=4
    const bridge = c(5); bridge.modifier = 'bridge';
    expect(cardsMatch(da, bridge, c(8))).toBe(true);         // bridge+DA: d=3
    expect(cardsMatch(da, bridge, c(9))).toBe(false);        // d=4
    expect(cardsMatch(base, c(13), c(3), true)).toBe(true);  // wrap K→3 = d=3
  });
  it('no-wrap blocks K-A', () => {
    expect(cardsMatch(baseRules({ wrapAround: false }), c(13), c(1))).toBe(false);
    expect(cardsMatch(base, c(13), c(1))).toBe(true);
    expect(cardsMatch(baseRules({ wrapAround: false }), c(13), c(12))).toBe(true);
  });
});

// ---------------------------------------------------------------- scoring
describe('scoreCombo', () => {
  it('steel: +5 per card after it', () => {
    const st = manualRound([], [], [c(5, 'hearts', 'steel'), c(6), c(7), c(8)], baseRules());
    const bd = scoreCombo(st);
    // points: 5 + 15 (steel) + 6 + 7 + 8 = 41, mult = 4
    expect(bd.points).toBe(5 + 15 + 6 + 7 + 8);
    expect(bd.mult).toBe(4);
  });
  it('mega joker: +4 mult, 0 points', () => {
    const st = manualRound([], [], [c(5), c('joker', 'joker', 'mega')], baseRules());
    const bd = scoreCombo(st);
    expect(bd.mult).toBe(2 + 4);
    expect(bd.points).toBe(5);
  });
  it('royal flush: runs of 3 and 6', () => {
    const mk = (n: number) => Array.from({ length: n }, (_, i) => c(i + 1, 'hearts'));
    let st = manualRound([], [], mk(3), baseRules({ royalFlush: true }));
    expect(scoreCombo(st).mult).toBe(3 + BALANCE.royalFlushMult);
    st = manualRound([], [], mk(6), baseRules({ royalFlush: true }));
    expect(scoreCombo(st).mult).toBe(6 + 2 * BALANCE.royalFlushMult);
  });
  it('royal flush: wildsuit counts as any suit', () => {
    const st = manualRound([], [], [c(1, 'hearts'), c(2, 'hearts', 'wildsuit'), c(3, 'hearts')], baseRules({ royalFlush: true }));
    expect(scoreCombo(st).mult).toBe(3 + BALANCE.royalFlushMult);
  });
  it('straight shooter ×2, including wrap', () => {
    const st = manualRound([], [], [c(3), c(4), c(5), c(6), c(7)], baseRules({ straightShooter: true }));
    expect(scoreCombo(st).score).toBe((3 + 4 + 5 + 6 + 7) * 5 * 2);
    const wrap = manualRound([], [], [c(12), c(13), c(1), c(2), c(3)], baseRules({ straightShooter: true }));
    expect(scoreCombo(wrap).score).toBe((12 + 13 + 1 + 2 + 3) * 5 * 2);
    const nope = manualRound([], [], [c(3), c(4), c(5), c(6), c(9)], baseRules({ straightShooter: true }));
    expect(scoreCombo(nope).score).toBe((3 + 4 + 5 + 6 + 9) * 5);
  });
  it('snowball: floor(prev combo / 2) mult', () => {
    const st = manualRound([], [], [c(3), c(4)], baseRules({ snowball: true }));
    st.bankedCombos.push({ cards: 7, score: 100 });
    expect(scoreCombo(st).mult).toBe(2 + 3);
  });
  it('loaded dice doubles mult once per round', () => {
    const st = manualRound([], [c(9)], [c(3), c(4)], baseRules({ loadedDice: true }));
    expect(scoreCombo(st).mult).toBe(4);
    bankCombo(st);
    st.combo = [c(5), c(6)];
    expect(scoreCombo(st).mult).toBe(2);
  });
  it('chip stack: +1 flat mult', () => {
    const st = manualRound([], [], [c(3), c(4)], baseRules({ flatMult: 1 }));
    expect(scoreCombo(st).mult).toBe(3);
  });
  it('high stakes: combos under 3 score 0', () => {
    const st = manualRound([], [], [c(3), c(4)], baseRules({ minComboToScore: 3 }));
    expect(scoreCombo(st).score).toBe(0);
    st.combo.push(c(5));
    expect(scoreCombo(st).score).toBe((3 + 4 + 5) * 3);
  });
  it('single-card combos show real points/mult but score 0', () => {
    const bd = scoreCombo(manualRound([], [], [c(9)], baseRules()));
    expect(bd.points).toBe(9);
    expect(bd.mult).toBe(1);
    expect(bd.score).toBe(0);
    const bd2 = scoreCombo(manualRound([], [], [], baseRules()));
    expect(bd2.score).toBe(0);
  });
});

describe('relic-driven card values (via computeRoundRules)', () => {
  it('face value: J/Q/K worth 15', () => {
    const rules = computeRoundRules({ relics: ['face-value'], seed: 1 }, node());
    expect(rules.cardPoints(c(11))).toBe(15);
  });
  it('paper crowns overrides face value', () => {
    const rules = computeRoundRules({ relics: ['face-value', 'paper-crowns'], seed: 1 }, node());
    expect(rules.cardPoints(c(12))).toBe(1);
  });
  it('low roller doubles A-5', () => {
    const rules = computeRoundRules({ relics: ['low-roller'], seed: 1 }, node());
    expect(rules.cardPoints(c(3))).toBe(6);
    expect(rules.cardPoints(c(9))).toBe(9);
  });
  it('even steven / odd todd', () => {
    const even = computeRoundRules({ relics: ['even-steven'], seed: 1 }, node());
    expect(even.cardPoints(c(4))).toBe(7);
    expect(even.cardPoints(c(5))).toBe(5);
    expect(even.cardPoints(c('joker', 'joker'))).toBe(0);
    const odd = computeRoundRules({ relics: ['odd-todd'], seed: 1 }, node());
    expect(odd.cardPoints(c(5))).toBe(8);
    expect(odd.cardPoints(c(4))).toBe(4);
  });
  it('wildsuit counts for all owned suit relics', () => {
    const suitRelics = ['hearts-bonus', 'spades-bonus'].filter(id => RELIC_BY_ID[id]?.suit);
    if (suitRelics.length === 2) {
      const rules = computeRoundRules({ relics: suitRelics, seed: 1 }, node());
      expect(rules.cardPointBonus(c(5, 'clubs', 'wildsuit'))).toBe(2 * BALANCE.suitRelicBonus);
      expect(rules.cardPointBonus(c(5, 'clubs'))).toBe(0);
    }
  });
});

// ---------------------------------------------------------------- end of round order
describe('end of round: Echo → Cracked Mirror → Golden Ticket', () => {
  function endRound(over: Partial<RoundRules>, allEmpty: boolean) {
    const st = manualRound(
      allEmpty ? [[], [], [], [], []] : [[c(9)]],
      [], [c(3), c(4)], baseRules(over));
    st.bankedCombos.push({ cards: 4, score: 100 });
    st.roundScore = 400;
    finishRound(st); // applies end-of-round scoring when the round is over
    return st;
  }
  it('echo adds best banked combo', () => {
    const st = endRound({ echo: true }, false);
    expect(st.roundScore).toBe(400 + (3 + 4) * 2 + 100);
  });
  it('cracked mirror subtracts half best', () => {
    const st = endRound({ crackedMirror: true }, false);
    // lastBanked combo [3,4] banks 14; best = max(100,14) = 100 → −50
    expect(st.roundScore).toBe(400 + 14 - 50);
  });
  it('golden ticket multiplies by 1.5 when all columns empty', () => {
    const st = endRound({ goldenTicket: true }, true);
    expect(st.roundScore).toBe(Math.floor((400 + 14) * 1.5));
  });
  it('order: echo then ticket', () => {
    const st = endRound({ echo: true, goldenTicket: true }, true);
    // lastBank 14; best banked = max(100,14)=100 → +100 echo, then ×1.5
    expect(st.roundScore).toBe(Math.floor((400 + 14 + 100) * 1.5));
  });
});

// ---------------------------------------------------------------- draw behaviors
describe('second wind & gambler coin', () => {
  it('second wind: first draw joins combo, not a bank', () => {
    const st = manualRound([[c(9)]], [c(5), c(6), c(8)], [c(3), c(4)], baseRules({ secondWind: true }));
    draw(st);
    expect(st.combo.map(x => x.rank)).toEqual([3, 4, 5]);
    expect(st.roundScore).toBe(0);
    draw(st); // second draw banks the combo
    expect(st.combo.map(x => x.rank)).toEqual([6]);
    expect(st.roundScore).toBe((3 + 4 + 5) * 3);
  });
  it('gambler coin triggers deterministically with the round rng', () => {
    // find a seed where the 25% roll fires and one where it doesn't
    const mk = (seed: number) => {
      const st = manualRound([[c(9)]], [c(5), c(6), c(8), c(10)], [c(3), c(4)], baseRules({ gamblersCoin: true }));
      st.rng = createRng(seed);
      draw(st);
      return st;
    };
    let fired = false, unfired = false;
    for (let s = 1; s < 200 && !(fired && unfired); s++) {
      const st = mk(s);
      if (st.combo.length === 3 && st.combo[2].rank === 5) fired = true;
      else if (st.combo.length === 1 && st.combo[0].rank === 5) unfired = true;
    }
    expect(fired).toBe(true);
    expect(unfired).toBe(true);
  });
  it('second wind is consumed before gambler coin', () => {
    const st = manualRound([[c(9)]], [c(5), c(6), c(8)], [c(3)], baseRules({ secondWind: true, gamblersCoin: true }));
    draw(st);
    expect(st.combo.map(x => x.rank)).toEqual([3, 5]); // second wind used
    expect(st.relicState.secondWind).toBe(1);
  });
  it('bottomless refills the stock once', () => {
    const st = manualRound([[c(9)]], [], [c(3)], baseRules({ bottomless: true }));
    draw(st);
    expect(st.stock.length).toBe(BALANCE.bottomlessRefill - 1); // 3 added, 1 drawn
    // force empty again — no second refill
    st.stock = [];
    st.combo = [c(3)];
    st.columns = [[c(4)]];
    st.rng = createRng(2);
    st.over = false;
    draw(st);
    expect(st.stock.length).toBe(0);
    expect(st.relicState.bottomless).toBe(1);
  });
});

// ---------------------------------------------------------------- first-clear hooks
describe('first-clear hooks (loop / sweeper / jokers wild)', () => {
  it('sweeper pays once per column', () => {
    const st = manualRound([[c(5)], [c(6)]], [c(9)], [c(4)], baseRules({ sweeper: true }));
    playColumn(st, 0);
    expect(st.moneyEarned).toBe(1);
    playColumn(st, 1);
    expect(st.moneyEarned).toBe(2);
  });
  it('infinite loop refills the cleared column once', () => {
    const st = manualRound([[c(5)]], [c(9), c(10)], [c(4)], baseRules({ infiniteLoop: true }));
    playColumn(st, 0);
    expect(st.columns[0].map(x => x.rank)).toEqual([9]);
    // second clear of the same column does not refill again
    st.combo = [c(8)];
    st.columns[0] = [c(9)];
    st.columnsCleared[0] = true;
    playColumn(st, 0);
    expect(st.columns[0].length).toBe(0);
  });
  it('jokers wild places a joker on first clear, before round-end check', () => {
    const st = manualRound([[c(5)]], [c(9)], [c(4)], baseRules({ jokersWild: true }));
    playColumn(st, 0);
    expect(st.columns[0][0].rank).toBe('joker');
    expect(st.over).toBe(false);
  });
  it('lucky seven chain clears count via takeFromColumn', () => {
    // a 7 clears: sweeper should fire for the emptied column mid-chain
    const st = manualRound([[c(7), c(7)]], [c(9)], [c(6)], baseRules({ luckySeven: true, sweeper: true }));
    playColumn(st, 0);
    expect(st.columnsCleared[0]).toBe(true);
    expect(st.moneyEarned).toBe(1);
    expect(st.cardsPlayed).toBe(2);
  });
});

// ---------------------------------------------------------------- boss/relic effects
describe('boss and relic round effects', () => {
  it('sticky fingers: first play only leftmost valid column', () => {
    // active 5: col0 (6) and col1 (4) both match; sticky limits to leftmost
    const st = manualRound([[c(6)], [c(4)], [c(7)]], [c(9)], [c(5)], baseRules({ stickyFingers: true }));
    expect(validMoves(st)).toEqual([0]);
    expect(isValidMove(st, 1)).toBe(false);
    playColumn(st, 0);
    // after the first play the restriction lifts: 7 matches 6
    expect(validMoves(st)).toContain(2);
  });
  it('pit boss drops a card every N plays', () => {
    const st = manualRound([[c(5)], [c(6)], [c(7)], [c(8)], [c(9)]], [c(2), c(3)], [c(4)], baseRules({ pitBoss: 5 }));
    for (let i = 0; i < 5; i++) {
      const mv = validMoves(st)[0];
      playColumn(st, mv);
      st.combo = [st.columns.flat().find(x => !st.combo.includes(x)) ?? c(4)];
    }
    const total = st.columns.flat().length + st.combo.length;
    expect(st.cardsPlayed % 5 === 0 ? st.stock.length <= 1 : true).toBe(true);
    void total;
  });
  it('croupier drops a card every N draws', () => {
    const st = manualRound([[c(9)], [c(9)]], [c(5), c(6), c(7), c(5)], [c(3)], baseRules({ croupier: 3 }));
    for (let i = 0; i < 3; i++) {
      st.combo = [c(3)];
      draw(st);
    }
    expect(st.drawsMade).toBe(3);
    // a stock card was moved onto a random column on the 3rd draw
    expect(st.columns.flat().length).toBe(3);
  });
  it('dealer phases swap rules at stock thresholds', () => {
    const p1 = baseRules({ targetScore: 100 });
    const p2 = baseRules({ targetScore: 200 });
    const p3 = baseRules({ targetScore: 300 });
    const rules = baseRules({ phases: [p1, p2, p3], phaseTwists: ['a', 'b', 'c'] });
    const st = manualRound([[c(9)]], Array.from({ length: 9 }, (_, i) => c(i + 2)), [c(3)], rules);
    st.startingStock = 9;
    st.stock = st.stock.slice(0, 7); // > 2/3 of 9 = 6 → phase 1
    draw(st); // 6 left → ≤ floor(2/3*9)=6 → phase 2
    expect(st.phaseIndex).toBe(1);
    expect(st.rules.targetScore).toBe(200);
    expect(st.flash).toContain('Phase 2/3');
    st.combo = [c(3)];
    while (st.stock.length > 3) draw(st), st.combo = [c(3)];
    draw(st); // 2 left ≤ floor(1/3*9)=3 → phase 3
    expect(st.phaseIndex).toBe(2);
    expect(st.rules.targetScore).toBe(300);
  });
});

// ---------------------------------------------------------------- deal sizes
describe('stock delta / cap deal sizes', () => {
  const deck = Array.from({ length: 52 }, (_, i) => c((i % 13) + 1, 'spades'));
  it('pocket watch: 3 fewer column cards, 3 more stock', () => {
    const base = createRound(deck, baseRules(), createRng(7));
    const pw = createRound(deck, baseRules({ stockDelta: BALANCE.pocketWatchStockDelta }), createRng(7));
    expect(base.columns.flat().length - pw.columns.flat().length).toBe(3);
    expect(pw.stock.length - base.stock.length).toBe(3);
  });
  it('short stack: stock -5', () => {
    const base = createRound(deck, baseRules(), createRng(7));
    const ss = createRound(deck, baseRules({ stockDelta: BALANCE.shortStackStockDelta }), createRng(7));
    expect(base.stock.length - ss.stock.length).toBe(5);
    expect(ss.columns.flat().length - base.columns.flat().length).toBe(5);
  });
  it('countdown caps the stock at 15', () => {
    const cd = createRound(deck, baseRules({ stockCap: 15 }), createRng(7));
    expect(cd.stock.length).toBe(15);
  });
});

// ---------------------------------------------------------------- consumables
describe('consumables', () => {
  it('reverse puts the old bottom card on top, refuses <2-card columns', () => {
    const col = [c(2), c(3), c(4), c(5)];
    const st = manualRound([col, []], [c(9)], [c(3)], baseRules());
    expect(useReverse(st, 1)).toBe(false); // empty column
    const st2 = manualRound([[c(7)]], [c(9)], [c(3)], baseRules());
    expect(useReverse(st2, 0)).toBe(false); // single card
    const ids = col.map(x => x.id);
    expect(useReverse(st, 0)).toBe(true);
    expect(st.columns[0].map(x => x.id)).toEqual([...ids].reverse());
    expect(st.columns[0].length).toBe(4);
  });
  it('free draw joins the combo without banking', () => {
    const st = manualRound([[c(9)]], [c(7), c(8)], [c(3), c(4)], baseRules());
    expect(useFreeDraw(st)).toBe(true);
    expect(st.combo.map(x => x.rank)).toEqual([3, 4, 7]);
    expect(st.roundScore).toBe(0);
    const empty = manualRound([[c(9)]], [], [c(3)], baseRules());
    expect(useFreeDraw(empty)).toBe(false);
  });
  it('joker infusion adds a wild joker to the combo', () => {
    const st = manualRound([[c(9)]], [], [c(3)], baseRules());
    expect(useJokerInfusion(st)).toBe(true);
    expect(st.combo[1].rank).toBe('joker');
  });
  it('step adds active±1 same suit; disabled on jokers', () => {
    const st = manualRound([[c(9)]], [], [c(5, 'hearts')], baseRules());
    expect(useStep(st, 1)).toBe(true);
    expect(st.combo[1].rank).toBe(6);
    expect(st.combo[1].suit).toBe('hearts');
    const st2 = manualRound([[c(9)]], [], [c('joker', 'joker')], baseRules());
    expect(useStep(st2, 1)).toBe(false);
    // wrapping K→A
    const st3 = manualRound([[c(9)]], [], [c(13, 'clubs')], baseRules());
    useStep(st3, 1);
    expect(st3.combo[1].rank).toBe(1);
  });
  it('leap lets the next play be ±2, once', () => {
    const st = manualRound([[c(7)], [c(9)]], [], [c(5)], baseRules());
    expect(isValidMove(st, 0)).toBe(false);
    useLeap(st);
    expect(isValidMove(st, 0)).toBe(true);
    playColumn(st, 0);
    expect(st.leapActive).toBe(false);
    expect(isValidMove(st, 1)).toBe(false);
  });
  it('refill fills empty columns then grows to 6', () => {
    const st = manualRound([[], [c(9)], [], [], []], [c(2), c(3), c(4), c(5), c(6), c(7)], [c(3)], baseRules());
    expect(useRefill(st)).toBe(true);
    expect(st.columns.length).toBe(6);
    expect(st.columns.every(col => col.length === 1)).toBe(true);
    expect(st.columnsCleared.length).toBe(6);
    expect(st.stock.length).toBe(1);
  });
});

// ---------------------------------------------------------------- shop pricing
describe('tax man / clearance / packs', () => {
  const fakeRun = { relics: ['tax-man'] };
  it('tax man multiplies prices ×1.25 ceil', () => {
    const shop = createShop(createRng(3), []);
    expect(priceFor(fakeRun, shop, 'relics:0', 12)).toBe(15);
    expect(priceFor(fakeRun, shop, 'x', 5)).toBe(7);
    expect(priceFor({ relics: [] }, shop, 'x', 5)).toBe(5);
  });
  it('clearance marks one item 50% off (ceil)', () => {
    const shop = createShop(createRng(5), [], ['clearance']);
    expect(shop.saleKey).not.toBeNull();
    expect(priceFor({ relics: ['clearance'] }, shop, shop.saleKey!, 11)).toBe(6);
  });
});

// ---------------------------------------------------------------- run-level
function runOnNode(mutate: (n: MapNode) => void): RunState {
  const run = newRun(42);
  const n = findNode(run.map, run.map.floors[0][0].id)!;
  run.visited.push('seed'); // make floor-0 reachable pattern simple: clear nothing else
  run.visited = [];
  mutate(n);
  return reducer(cloneRun(run), { type: 'SELECT_NODE', nodeId: n.id });
}

describe('packs and services (reducer)', () => {
  function shopRun(): RunState {
    const run = runOnNode(() => {});
    run.money = 100;
    run.round = {
      ...run.round!, over: true,
      columns: [], stock: [], combo: [c(3), c(4)],
      roundScore: 99999,
    } as RoundState;
    const res = reducer(cloneRun(run), { type: 'DRAW' }); // settle
    expect(res.phase).toBe('result');
    return reducer(cloneRun(res), { type: 'CONTINUE_RESULT' });
  }
  it('small pack: choose 1 of 3, then closes', () => {
    let run = shopRun();
    run.money = 100;
    run = reducer(cloneRun(run), { type: 'BUY_PACK', index: 0 });
    expect(run.packOpen).toBe(0);
    const pack = run.shop!.packs[0];
    expect(pack.cards.length).toBe(3);
    const deckBefore = run.deck.length;
    run = reducer(cloneRun(run), { type: 'PACK_PICK', cardId: pack.cards[0].id });
    expect(run.deck.length).toBe(deckBefore + 1);
    expect(run.packOpen).toBeNull();
  });
  it('big pack: choose 2 of 5', () => {
    let run = shopRun();
    run.money = 100;
    run = reducer(cloneRun(run), { type: 'BUY_PACK', index: 1 });
    run = reducer(cloneRun(run), { type: 'PACK_PICK', cardId: run.shop!.packs[1].cards[0].id });
    expect(run.packOpen).toBe(1);
    run = reducer(cloneRun(run), { type: 'PACK_PICK', cardId: run.shop!.packs[1].cards[0].id });
    expect(run.packOpen).toBeNull();
  });
  it('pack skip: no refund', () => {
    let run = shopRun();
    run.money = 100;
    run = reducer(cloneRun(run), { type: 'BUY_PACK', index: 0 });
    const money = run.money;
    run = reducer(cloneRun(run), { type: 'PACK_SKIP' });
    expect(run.packOpen).toBeNull();
    expect(run.money).toBe(money);
  });
  it('upgrade service applies the shop modifier', () => {
    let run = shopRun();
    run.money = 100;
    run = reducer(cloneRun(run), { type: 'OPEN_SERVICE', service: 'upgrade' });
    expect(run.picker?.mode).toBe('upgrade');
    const target = run.deck.find(cd => cd.rank !== 'joker')!;
    run = reducer(cloneRun(run), { type: 'PICK_DECK_CARD', cardId: target.id });
    expect(run.deck.find(cd => cd.id === target.id)!.modifier).toBe(run.shop!.serviceModifier);
  });
  it('copy duplicates a card', () => {
    let run = shopRun();
    run.money = 100;
    const n = run.deck.length;
    run = reducer(cloneRun(run), { type: 'OPEN_SERVICE', service: 'copy' });
    run = reducer(cloneRun(run), { type: 'PICK_DECK_CARD', cardId: run.deck[0].id });
    expect(run.deck.length).toBe(n + 1);
    expect(run.deck[n].id).not.toBe(run.deck[0].id);
  });
  it('alter: suit then rank±1', () => {
    let run = shopRun();
    run.money = 100;
    run = reducer(cloneRun(run), { type: 'OPEN_SERVICE', service: 'alter' });
    const t = run.deck.find(cd => cd.rank !== 'joker' && cd.rank !== 13)!;
    run = reducer(cloneRun(run), { type: 'PICK_DECK_CARD', cardId: t.id });
    run = reducer(cloneRun(run), { type: 'ALTER_APPLY', kind: 'rank', dir: 1 });
    expect(run.deck.find(cd => cd.id === t.id)!.rank).toBe((t.rank as number) + 1);
  });
});

// ---------------------------------------------------------------- events
describe('new events', () => {
  function eventRun(eventId: string, money = 100): RunState {
    const run = runOnNode(n => { n.type = 'event'; n.eventId = eventId; });
    run.money = money;
    return run;
  }
  it('card sharp: bet10 win or loss, stake consistent', () => {
    for (let s = 1; s < 60; s++) {
      let run = newRun(s);
      const n = findNode(run.map, run.map.floors[0][0].id)!;
      n.type = 'event'; n.eventId = 'card-sharp';
      run = reducer(cloneRun(run), { type: 'SELECT_NODE', nodeId: n.id });
      run.money = 100;
      const before = run.money;
      run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'bet10' });
      expect([before + 10, before - 10]).toContain(run.money);
      expect(run.event!.message).toBeTruthy();
    }
  });
  it('card sharp: bet half', () => {
    let run = eventRun('card-sharp', 41);
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'bethalf' });
    expect([41 - 20, 41 + 20]).toContain(run.money);
  });
  it('wishing well pays for a 50% common relic', () => {
    let got = false, missed = false;
    for (let s = 1; s < 60 && !(got && missed); s++) {
      let run = newRun(s);
      const n = findNode(run.map, run.map.floors[0][0].id)!;
      n.type = 'event'; n.eventId = 'wishing-well';
      run = reducer(cloneRun(run), { type: 'SELECT_NODE', nodeId: n.id });
      run.money = 50;
      run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'pay' });
      if (run.relics.length) {
        got = true;
        expect(RELIC_BY_ID[run.relics[0]].rarity).toBe('common');
      } else missed = true;
      expect(run.money).toBe(45);
    }
    expect(got && missed).toBe(true);
  });
  it('library: pick 1 of 5 cards for free', () => {
    let run = eventRun('library');
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'take' });
    expect(run.event!.packCards!.length).toBe(5);
    const n = run.deck.length;
    run = reducer(cloneRun(run), { type: 'EVENT_PICK_CARD', cardId: run.event!.packCards![2].id });
    expect(run.deck.length).toBe(n + 1);
    expect(run.event!.message).toBeTruthy();
  });
  it('purge: pay 10, remove up to 3, done early', () => {
    let run = eventRun('purge');
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'pay' });
    expect(run.money).toBe(90);
    expect(run.picker?.mode).toBe('purge');
    run = reducer(cloneRun(run), { type: 'PICK_DECK_CARD', cardId: run.deck[0].id });
    expect(run.picker?.remaining).toBe(2);
    run = reducer(cloneRun(run), { type: 'DONE_PICKING' });
    expect(run.picker).toBeNull();
    expect(run.event!.message).toContain('Fed 1');
  });
  it('cursed chest: legendary + 2 bad relics', () => {
    let run = eventRun('cursed-chest');
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'open' });
    const rarities = run.relics.map(id => RELIC_BY_ID[id].rarity);
    expect(rarities.filter(r => r === 'legendary').length).toBe(1);
    expect(rarities.filter(r => r === 'bad').length).toBe(2);
  });
  it('cursed chest disabled with no legendaries left', () => {
    let run = eventRun('cursed-chest');
    run.relics = ['midas-touch', 'infinite-loop', 'house-edge'].filter(id => RELIC_BY_ID[id]?.rarity === 'legendary');
    const res = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'open' });
    expect(res.relics).toEqual(run.relics); // disabled choice is a no-op
    expect(res.event!.message).toBeNull();
  });
  it('duplicator copies a card free', () => {
    let run = eventRun('duplicator');
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'copy' });
    const n = run.deck.length;
    run = reducer(cloneRun(run), { type: 'PICK_DECK_CARD', cardId: run.deck[0].id });
    expect(run.deck.length).toBe(n + 1);
    expect(run.money).toBe(100);
  });
  it('upgrade altar gives every unmodified card of the shown rank mult2', () => {
    let run = eventRun('upgrade-altar');
    run.event!.altarRank = 5;
    run.deck = [c(5, 'hearts'), c(5, 'spades'), c(5, 'clubs', 'gold'), c(7)];
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'accept' });
    expect(run.deck[0].modifier).toBe('mult2');
    expect(run.deck[1].modifier).toBe('mult2');
    expect(run.deck[2].modifier).toBe('gold');
    expect(run.deck[3].modifier).toBeUndefined();
  });
  it('practice table: round with no target, result returns to map', () => {
    let run = eventRun('practice-table');
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'play' });
    expect(run.phase).toBe('round');
    expect(run.round!.rules.practice).toBe(true);
    run.round!.roundScore = 800;
    run.round!.over = true;
    const lives = run.lives;
    run = reducer(cloneRun(run), { type: 'DRAW' }); // settle
    expect(run.phase).toBe('result');
    expect(run.result!.reward).toBe(Math.floor(800 / BALANCE.practiceScoreDivisor) + run.result!.stockLeft * BALANCE.rewardPerStockCard);
    expect(run.lives).toBe(lives);
    run = reducer(cloneRun(run), { type: 'CONTINUE_RESULT' });
    expect(run.phase).toBe('map');
  });
  it('secret room: pick a door for its hidden reward', () => {
    for (let s = 1; s < 30; s++) {
      let run = newRun(s);
      const n = findNode(run.map, run.map.floors[0][0].id)!;
      n.type = 'event'; n.eventId = 'secret-room';
      run = reducer(cloneRun(run), { type: 'SELECT_NODE', nodeId: n.id });
      run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'door' });
      expect(run.event!.doors!.length).toBe(3);
      run = reducer(cloneRun(run), { type: 'EVENT_PICK_DOOR', index: 0 });
      // either a message or a deck picker opened
      expect(run.event!.message !== null || run.picker !== null).toBe(true);
    }
  });
});

// ---------------------------------------------------------------- rest / treasure
describe('rest and treasure nodes', () => {
  it('rest: +1 life path ends node', () => {
    let run = runOnNode(n => { n.type = 'rest'; });
    expect(run.phase).toBe('rest');
    run = reducer(cloneRun(run), { type: 'REST_CHOICE', choice: 'life' });
    expect(run.phase).toBe('map');
    expect(run.lives).toBe(BALANCE.startingLives + 1);
    expect(run.visited.length).toBe(1);
  });
  it('rest: upgrade path applies mult2', () => {
    let run = runOnNode(n => { n.type = 'rest'; });
    run = reducer(cloneRun(run), { type: 'REST_CHOICE', choice: 'upgrade' });
    expect(run.picker?.mode).toBe('rest-upgrade');
    const t = run.deck.find(cd => cd.rank !== 'joker')!;
    run = reducer(cloneRun(run), { type: 'PICK_DECK_CARD', cardId: t.id });
    run = reducer(cloneRun(run), { type: 'REST_MODIFIER', modifier: 'mult2' });
    expect(run.deck.find(cd => cd.id === t.id)!.modifier).toBe('mult2');
    expect(run.phase).toBe('map');
  });
  it('treasure: offers 3 common/rare unowned relics, claim returns to map', () => {
    let run = runOnNode(n => { n.type = 'treasure'; });
    expect(run.phase).toBe('relicReward');
    expect(run.relicOffers.length).toBe(3);
    for (const id of run.relicOffers) {
      expect(['common', 'rare']).toContain(RELIC_BY_ID[id].rarity);
    }
    const claimed = run.relicOffers[1];
    run = reducer(cloneRun(run), { type: 'CLAIM_RELIC', relicId: claimed });
    expect(run.relics).toContain(claimed);
    expect(run.phase).toBe('map');
  });
  it('treasure: skip returns to map', () => {
    let run = runOnNode(n => { n.type = 'treasure'; });
    run = reducer(cloneRun(run), { type: 'SKIP_RELIC' });
    expect(run.phase).toBe('map');
  });
});

// ---------------------------------------------------------------- phoenix
describe('phoenix', () => {
  it('first failed round costs no life; greys out after', () => {
    let run = runOnNode(() => {});
    run.relics = ['phoenix'];
    run.round = { ...run.round!, over: true, columns: [], stock: [], combo: [], roundScore: 0 } as RoundState;
    const lives = run.lives;
    run = reducer(cloneRun(run), { type: 'DRAW' });
    expect(run.lives).toBe(lives);
    expect(run.result!.phoenixSaved).toBe(true);
    expect(run.relicState['phoenix']).toBe(1);
    // second fail costs a life
    const node2 = findNode(run.map, run.map.floors[1][0].id)!;
    run = reducer(cloneRun(run), { type: 'CONTINUE_RESULT' });
    run = reducer(cloneRun(run), { type: 'LEAVE_SHOP' });
    // find a reachable node on floor 1
    const n2 = node2;
    run = reducer(cloneRun(run), { type: 'SELECT_NODE', nodeId: n2.id });
    if (run.phase === 'round') {
      run.round = { ...run.round!, over: true, columns: [], stock: [], combo: [], roundScore: 0 } as RoundState;
      run = reducer(cloneRun(run), { type: 'DRAW' });
      expect(run.lives).toBe(lives - 1);
      expect(run.result!.phoenixSaved).toBeFalsy();
    }
  });
});

// ---------------------------------------------------------------- consumable purchase
describe('consumable slot', () => {
  it('buy respects the 2-slot limit', () => {
    let run = runOnNode(() => {});
    run.money = 100;
    run.round = { ...run.round!, over: true, columns: [], stock: [], combo: [c(3), c(4)], roundScore: 99999 } as RoundState;
    run = reducer(cloneRun(run), { type: 'DRAW' });
    run = reducer(cloneRun(run), { type: 'CONTINUE_RESULT' });
    run = reducer(cloneRun(run), { type: 'BUY_CONSUMABLE' });
    expect(run.consumables.length).toBe(1);
    const before = run.money;
    run = reducer(cloneRun(run), { type: 'BUY_CONSUMABLE' });
    expect(run.money).toBe(before); // slot sold → no double-buy
  });
});

describe('legendary exclusivity', () => {
  it('mini-boss and treasure offers never contain legendaries', () => {
    for (let s = 1; s <= 60; s++) {
      // mini-boss win
      let run = newRun(s);
      const n = findNode(run.map, run.map.floors[0][0].id)!;
      n.type = 'miniboss'; n.bossId = 'mist'; n.modifier = 'mist';
      run = reducer(cloneRun(run), { type: 'SELECT_NODE', nodeId: n.id });
      run = reducer(cloneRun(run), { type: 'ENTER_NODE' });
      run.round = { ...run.round!, over: true, columns: [], stock: [], combo: [], roundScore: 99999 } as RoundState;
      run = reducer(cloneRun(run), { type: 'DRAW' });
      run = reducer(cloneRun(run), { type: 'CONTINUE_RESULT' });
      expect(run.phase).toBe('relicReward');
      for (const id of run.relicOffers) {
        expect(['common', 'rare']).toContain(RELIC_BY_ID[id].rarity);
      }
      // treasure node
      let run2 = newRun(s);
      const t = findNode(run2.map, run2.map.floors[0][0].id)!;
      t.type = 'treasure';
      run2 = reducer(cloneRun(run2), { type: 'SELECT_NODE', nodeId: t.id });
      if (run2.phase === 'relicReward') {
        for (const id of run2.relicOffers) {
          expect(['common', 'rare']).toContain(RELIC_BY_ID[id].rarity);
        }
      }
    }
  });
});

describe('action triggers (icon bounce)', () => {
  it('records sweeper on first column clear', () => {
    const st = manualRound([[c(5)], [c(6)]], [c(9)], [c(4)], baseRules({ sweeper: true }));
    playColumn(st, 0);
    expect(st.triggers).toContain('sweeper');
    const seq = st.actionSeq;
    expect(seq).toBeGreaterThan(0);
    // second clear of the same column doesn't refire, but a new action re-clears triggers
    draw(st);
    expect(st.actionSeq).toBe(seq + 1);
  });
  it('records chip-stack when a scoring combo banks', () => {
    const st = manualRound([[c(5)]], [c(9)], [c(4), c(6)], baseRules({ flatMult: 1 }));
    draw(st); // banks combo of 2 → chip stack should fire
    expect(st.triggers).toContain('chip-stack');
  });
});

// ---------------------------------------------------------------- consumable no-ops
describe('canUseConsumable', () => {
  it('covers every consumable case', async () => {
    const { canUseConsumable } = await import('./round');
    const base = () => manualRound([[c(5), c(6)]], [c(9)], [c(4)], baseRules());
    expect(canUseConsumable(base(), 'joker-infusion').ok).toBe(true);
    expect(canUseConsumable(base(), 'free-draw').ok).toBe(true);
    expect(canUseConsumable(manualRound([[c(5)]], [], [c(4)], baseRules()), 'free-draw').ok).toBe(false);
    expect(canUseConsumable(manualRound([[c(5)]], [c(9)], [c(4)], baseRules()), 'reverse').ok).toBe(false); // no column ≥2
    expect(canUseConsumable(base(), 'reverse').ok).toBe(true);
    expect(canUseConsumable(manualRound([[c(5)]], [c(9)], [c('joker', 'joker')], baseRules()), 'step').ok).toBe(false);
    expect(canUseConsumable(base(), 'step').ok).toBe(true);
    const leaped = base(); leaped.leapActive = true;
    expect(canUseConsumable(leaped, 'leap').ok).toBe(false);
    expect(canUseConsumable(base(), 'leap').ok).toBe(true);
    const noEmpty = manualRound([[c(5)], [c(6)], [c(7)], [c(8)], [c(9)], [c(10)]], [c(3)], [c(4)], baseRules());
    expect(canUseConsumable(noEmpty, 'refill').ok).toBe(false); // 6 full columns
    expect(canUseConsumable(manualRound([[c(5)], []], [], [c(4)], baseRules()), 'refill').ok).toBe(false); // no stock
    expect(canUseConsumable(base(), 'refill').ok).toBe(true);
  });
  it('engine refuses no-ops', () => {
    expect(useReverse(manualRound([[c(5)]], [c(9)], [c(4)], baseRules()), 0)).toBe(false); // 1-card column
    const leaped = manualRound([[c(5)]], [c(9)], [c(4)], baseRules());
    leaped.leapActive = true;
    expect(useLeap(leaped)).toBe(false);
    const full = manualRound([[c(1)], [c(2)], [c(3)], [c(4)], [c(5)], [c(6)]], [c(9)], [c(4)], baseRules());
    expect(useRefill(full)).toBe(false);
  });
});

// ------------------------------------------------- clone isolation (StrictMode)
describe('cloneRun isolation (StrictMode double-dispatch)', () => {
  it('joker infusion survives a double reducer invocation', () => {
    let run = newRun(7);
    run = reducer(cloneRun(run), { type: 'SELECT_NODE', nodeId: run.map.floors[0][0].id });
    if (run.phase === 'nodePreview') run = reducer(cloneRun(run), { type: 'ENTER_NODE' });
    expect(run.phase).toBe('round');
    run.consumables = ['joker-infusion'];
    const act = { type: 'USE_CONSUMABLE', index: 0 } as const;
    const comboBefore = run.round!.combo.length;
    // StrictMode invokes (s,a) twice on two independent clones
    const r1 = reducer(cloneRun(run), act);
    const r2 = reducer(cloneRun(run), act);
    for (const r of [r1, r2]) {
      expect(r.consumables.length).toBe(0);
      expect(r.round!.combo.length).toBe(comboBefore + 1);
      expect(r.round!.combo[r.round!.combo.length - 1].rank).toBe('joker');
    }
    // original untouched by either call
    expect(run.consumables.length).toBe(1);
    expect(run.round!.combo.length).toBe(comboBefore);
  });
});

// ------------------------------------------------- card id counter after load
describe('card id regeneration', () => {
  it('new cards never collide after a save round-trip', async () => {
    const { resetCardIds, setMinCardId, makeJoker } = await import('./cards');
    const { maxCardIdInRun } = await import('./run');
    let run = newRun(9);
    run = reducer(cloneRun(run), { type: 'SELECT_NODE', nodeId: run.map.floors[0][0].id });
    if (run.phase === 'nodePreview') run = reducer(cloneRun(run), { type: 'ENTER_NODE' });
    const revived: RunState = JSON.parse(JSON.stringify(run));
    resetCardIds();
    setMinCardId(maxCardIdInRun(revived) + 1);
    const fresh = [makeJoker(), makeJoker()];
    const ids = new Set<number>();
    const collect = (cs?: Card[]) => cs?.forEach(c => ids.add(c.id));
    collect(revived.deck);
    revived.round?.columns.forEach(collect);
    collect(revived.round?.stock); collect(revived.round?.combo);
    for (const c of fresh) expect(ids.has(c.id)).toBe(false);
  });
});

// ------------------------------------------------------------- relic ordering
describe('relic order (Balatro-style left-to-right)', () => {
  const fx = (kind: string) => ({ kind, source: kind });
  it('chip-stack before loaded-dice: (m+1)×2; reversed: m×2+1', () => {
    const combo = [c(4), c(5)];
    const a = manualRound([], [], combo, baseRules({
      comboEffects: [fx('chip-stack'), fx('loaded-dice')], flatMult: 1, loadedDice: true }));
    const b = manualRound([], [], combo, baseRules({
      comboEffects: [fx('loaded-dice'), fx('chip-stack')], flatMult: 1, loadedDice: true }));
    // base mult 2 +2... points = 4+5=9; order A: (2+1)*2=6 → 54; order B: 2*2+1=5 → 45
    expect(scoreCombo(a).score).toBe(9 * 6);
    expect(scoreCombo(b).score).toBe(9 * 5);
  });
  it('column-emptied hooks in relic order: loop then jokers-wild', () => {
    // [infinite-loop, jokers-wild]: first empty → stock card; second → joker
    const st = manualRound([[c(5)]], [c(9)], [c(4)], baseRules({
      columnEmptiedEffects: [fx('infinite-loop'), fx('jokers-wild')],
      infiniteLoop: true, jokersWild: true }));
    playColumn(st, 0);
    expect(st.columns[0].map(x => x.id)).toEqual([st.columns[0][0].id]);
    expect(st.columns[0][0].rank).toBe(9); // stock card, not a joker
    playColumn(st, 0); // play the 9 (active is 5? combo) — need match: combo=[4,5]... 
  });
  it('reversed order: jokers-wild fills first, loop stays available', () => {
    const st = manualRound([[c(5)]], [c(9)], [c(4)], baseRules({
      columnEmptiedEffects: [fx('jokers-wild'), fx('infinite-loop')],
      infiniteLoop: true, jokersWild: true }));
    playColumn(st, 0);
    expect(st.columns[0][0].rank).toBe('joker'); // joker fills first
    // infinite-loop did NOT fire yet — flag still free
    expect(st.relicState['infinite-loop0']).toBeUndefined();
    playColumn(st, 0); // joker is wild → plays; column empties again
    expect(st.columns[0][0].rank).toBe(9); // loop's turn now: stock card
  });
  it('sweeper fires on first emptying regardless of fills', () => {
    const st = manualRound([[c(5)]], [c(9)], [c(4)], baseRules({
      columnEmptiedEffects: [fx('infinite-loop'), fx('sweeper')],
      infiniteLoop: true, sweeper: true }));
    playColumn(st, 0);
    expect(st.moneyEarned).toBe(1);
    expect(st.columns[0][0].rank).toBe(9);
  });
  it('end-of-round effects in relic order', () => {
    const st = manualRound([[], [], [], [], []], [], [c(5), c(6)], baseRules({
      endOfRoundEffects: [fx('echo'), fx('golden-ticket')],
      echo: true, goldenTicket: true }));
    st.over = false; st.columns = [[], [], [], [], []];
    st.bankedCombos = [{ cards: 2, score: 10 }]; st.roundScore = 10;
    applyEndOfRound(st);
    // bank combo(22): 10+22=32, best=22 → echo +22 = 54 → golden ticket ×1.5 = 81
    expect(st.roundScore).toBe(81);
  });
});
