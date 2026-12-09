import { BALANCE } from './balance';
import type { Card } from './types';
import { standardDeck } from './cards';
import { createRng, nextFloat, type Rng } from './rng';
import {
  generateActMap, findNode, reachableNodes, chooseBosses, bossById,
  type ActMap, type MapNode,
} from './map';
import { computeRoundRules } from './rules';
import {
  createRound, draw, playColumn, isRoundOver, finishRound,
  type RoundState, type RoundResult,
} from './round';
import { createShop, rerollShop, rerollCost, removeCost, type ShopState } from './shop';
import { eventDefFor, randomRelicOfRarity, randomBadRelic, randomSwapRelic, rollTransmutation, rollRecolor } from './events';
import { RELIC_BY_ID, RELICS } from './relics';

export type Phase =
  | 'map' | 'nodePreview' | 'round' | 'event' | 'result' | 'relicReward' | 'shop'
  | 'victory' | 'gameover';

export interface EventSession {
  eventId: string;
  transmute?: { fromRank: number; toRank: number };
  recolor?: { fromSuit: string; toSuit: string };
  message: string | null; // feedback after a choice
}

export interface RunStats {
  roundsPlayed: number;
  roundsWon: number;
  cardsPlayed: number;
  bestCombo: number;
  moneyEarned: number;
}

export interface RunState {
  seed: number;
  rng: Rng;
  deck: Card[];
  relics: string[];
  money: number;
  lives: number;
  act: number;
  map: ActMap;
  bosses: string[]; // per act
  visited: string[]; // node ids taken
  phase: Phase;
  round: RoundState | null;
  result: RoundResult | null;
  resultNodeId: string | null;
  shop: ShopState | null;
  event: EventSession | null;
  previewNodeId: string | null;
  relicOffers: string[];
  removingCard: boolean; // shop remove-picker open
  removeUses: number;
  bossRetry: boolean; // failed final boss → replay after shop
  stats: RunStats;
}

export function newRun(seed?: number): RunState {
  const s = seed ?? ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  const rng = createRng(s);
  const bosses = chooseBosses(rng);
  const map = generateActMap(rng, 0, bosses[0]);
  return {
    seed: s, rng,
    deck: standardDeck(BALANCE.jokersInStartingDeck),
    relics: [], money: BALANCE.startingMoney, lives: BALANCE.startingLives,
    act: 0, map, bosses, visited: [],
    phase: 'map', round: null, result: null, resultNodeId: null,
    shop: null, event: null, previewNodeId: null, relicOffers: [],
    removingCard: false, removeUses: 0, bossRetry: false,
    stats: { roundsPlayed: 0, roundsWon: 0, cardsPlayed: 0, bestCombo: 0, moneyEarned: 0 },
  };
}

export type Action =
  | { type: 'NEW_RUN' }
  | { type: 'SELECT_NODE'; nodeId: string }
  | { type: 'ENTER_NODE' }
  | { type: 'CANCEL_PREVIEW' }
  | { type: 'PLAY_COLUMN'; column: number }
  | { type: 'DRAW' }
  | { type: 'CONTINUE_RESULT' }
  | { type: 'CLAIM_RELIC'; relicId: string }
  | { type: 'SKIP_RELIC' }
  | { type: 'BUY_RELIC'; index: number }
  | { type: 'BUY_CARD'; index: number }
  | { type: 'OPEN_REMOVE' }
  | { type: 'REMOVE_CARD'; cardId: number }
  | { type: 'CANCEL_REMOVE' }
  | { type: 'REROLL' }
  | { type: 'LEAVE_SHOP' }
  | { type: 'EVENT_CHOICE'; choiceId: string; swapRelicId?: string }
  | { type: 'LEAVE_EVENT' }
  | { type: 'DEV_SEED'; relics: string[] };

function endNode(run: RunState, node: MapNode) {
  node.cleared = true;
  run.visited.push(node.id);
}

function afterShop(run: RunState) {
  run.shop = null;
  run.removingCard = false;
  if (run.bossRetry) {
    // replay the final boss
    const bossNode = run.map.floors[run.map.floors.length - 1][0];
    startRound(run, bossNode);
    return;
  }
  if (run.act >= BALANCE.acts - 1 && run.map.floors[BALANCE.floorsPerAct][0].cleared) {
    run.phase = 'victory';
    return;
  }
  const boss = run.map.floors[BALANCE.floorsPerAct][0];
  if (boss.cleared) {
    // advance to next act
    run.act += 1;
    run.map = generateActMap(run.rng, run.act, run.bosses[run.act]);
    run.visited = [];
  }
  run.phase = 'map';
}

function startRound(run: RunState, node: MapNode) {
  const rules = computeRoundRules(
    { relics: run.relics, seed: run.seed + node.globalIndex * 977 },
    node,
  );
  run.round = createRound(run.deck, rules, run.rng);
  run.resultNodeId = node.id;
  run.phase = 'round';
}

function settleRound(run: RunState) {
  if (!run.round || !isRoundOver(run.round)) return;
  const res = finishRound(run.round);
  run.result = res;
  run.money += res.reward;
  run.stats.moneyEarned += res.reward;
  run.stats.roundsPlayed += 1;
  if (res.success) run.stats.roundsWon += 1;
  else run.lives -= 1;
  const node = findNode(run.map, run.resultNodeId!);
  if (node) {
    if (res.success) endNode(run, node);
    else if (node.type === 'boss' && node.globalIndex === (BALANCE.acts - 1) * (BALANCE.floorsPerAct + 1) + BALANCE.floorsPerAct && run.lives > 0) {
      run.bossRetry = true; // failed final boss: replay after shop
    } else {
      endNode(run, node); // failed non-final nodes still count as visited
    }
  }
  run.round = null;
  run.phase = run.lives <= 0 ? 'gameover' : 'result';
}

export function reducer(run: RunState, action: Action): RunState {
  switch (action.type) {
    case 'NEW_RUN':
      return newRun();

    case 'SELECT_NODE': {
      const node = findNode(run.map, action.nodeId);
      if (!node || node.cleared) return run;
      if (!reachableNodes(run.map, run.visited).some(n => n.id === node.id)) return run;
      if (node.type === 'miniboss' || node.type === 'boss') {
        run.previewNodeId = node.id;
        run.phase = 'nodePreview';
      } else if (node.type === 'event') {
        const ev: EventSession = { eventId: node.eventId ?? 'relic-swap', message: null };
        if (ev.eventId === 'transmutation') ev.transmute = rollTransmutation(run.rng);
        if (ev.eventId === 'recolor') ev.recolor = rollRecolor(run.rng);
        run.event = ev;
        run.phase = 'event';
        run.resultNodeId = node.id;
      } else {
        startRound(run, node);
      }
      return run;
    }

    case 'ENTER_NODE': {
      const node = run.previewNodeId ? findNode(run.map, run.previewNodeId) : null;
      if (!node) return run;
      run.previewNodeId = null;
      startRound(run, node);
      return run;
    }

    case 'CANCEL_PREVIEW':
      run.previewNodeId = null;
      run.phase = 'map';
      return run;

    case 'PLAY_COLUMN': {
      if (run.phase !== 'round' || !run.round) return run;
      const before = run.round.combo.length;
      if (playColumn(run.round, action.column)) {
        run.stats.cardsPlayed += 1;
        run.stats.bestCombo = Math.max(run.stats.bestCombo, run.round.combo.length, before);
      }
      settleRound(run);
      return run;
    }

    case 'DRAW': {
      if (run.phase !== 'round' || !run.round) return run;
      draw(run.round);
      settleRound(run);
      return run;
    }

    case 'CONTINUE_RESULT': {
      if (run.phase !== 'result') return run;
      run.shop = createShop(run.rng, run.relics);
      const node = run.resultNodeId ? findNode(run.map, run.resultNodeId) : null;
      if (node?.type === 'miniboss' && run.result?.success) {
        const pool = RELICS.filter(r => r.rarity !== 'bad' && !run.relics.includes(r.id));
        const offers: string[] = [];
        while (offers.length < 3 && pool.length > 0) {
          const i = Math.floor(nextFloat(run.rng) * pool.length);
          offers.push(pool.splice(i, 1)[0].id);
        }
        if (offers.length > 0) {
          run.relicOffers = offers;
          run.phase = 'relicReward';
          return run;
        }
      }
      run.phase = 'shop';
      return run;
    }

    case 'CLAIM_RELIC': {
      if (run.phase !== 'relicReward' || !run.relicOffers.includes(action.relicId)) return run;
      run.relics.push(action.relicId);
      run.relicOffers = [];
      run.phase = 'shop';
      return run;
    }

    case 'SKIP_RELIC':
      if (run.phase !== 'relicReward') return run;
      run.relicOffers = [];
      run.phase = 'shop';
      return run;

    case 'BUY_RELIC': {
      const slot = run.shop?.relics[action.index];
      if (!slot || slot.sold || run.money < slot.price) return run;
      run.money -= slot.price;
      slot.sold = true;
      run.relics.push(slot.relic!.id);
      return run;
    }

    case 'BUY_CARD': {
      const slot = run.shop?.cards[action.index];
      if (!slot || slot.sold || run.money < slot.price) return run;
      run.money -= slot.price;
      slot.sold = true;
      run.deck.push(slot.card!);
      return run;
    }

    case 'OPEN_REMOVE':
      if (run.money < removeCost(run.removeUses) || run.deck.length <= 1) return run;
      run.removingCard = true;
      return run;

    case 'CANCEL_REMOVE':
      run.removingCard = false;
      return run;

    case 'REMOVE_CARD': {
      const cost = removeCost(run.removeUses);
      if (!run.removingCard || run.money < cost || run.deck.length <= 1) return run;
      const i = run.deck.findIndex(c => c.id === action.cardId);
      if (i < 0) return run;
      run.deck.splice(i, 1);
      run.money -= cost;
      run.removeUses += 1;
      run.removingCard = false;
      return run;
    }

    case 'REROLL': {
      if (!run.shop) return run;
      const cost = rerollCost(run.shop);
      if (run.money < cost) return run;
      run.money -= cost;
      rerollShop(run.rng, run.shop, run.relics);
      return run;
    }

    case 'LEAVE_SHOP':
      if (run.phase !== 'shop') return run;
      afterShop(run);
      return run;

    case 'EVENT_CHOICE': {
      if (run.phase !== 'event' || !run.event || run.event.message) return run;
      const ev = run.event;
      const def = eventDefFor(ev.eventId, {
        money: run.money, relics: run.relics, transmute: ev.transmute, recolor: ev.recolor,
      });
      const choice = def.choices.find(c => c.id === action.choiceId);
      if (!choice || choice.disabled) return run;
      switch (ev.eventId) {
        case 'devils-bargain': {
          const rare = randomRelicOfRarity(run.rng, 'rare', run.relics);
          const bad = randomBadRelic(run.rng, run.relics);
          if (rare) run.relics.push(rare.id);
          if (bad) run.relics.push(bad.id);
          ev.message = `Received ${rare?.name ?? 'nothing'} and ${bad?.name ?? 'nothing'}.`;
          break;
        }
        case 'relic-swap': {
          const idx = action.swapRelicId ? run.relics.indexOf(action.swapRelicId) : -1;
          if (idx < 0) { ev.message = 'Pick a relic to swap.'; return run; }
          const oldId = run.relics[idx];
          const oldRarity = RELIC_BY_ID[oldId]?.rarity ?? 'common';
          run.relics.splice(idx, 1);
          const rep = randomSwapRelic(run.rng, oldRarity, run.relics);
          if (rep) run.relics.push(rep.id);
          ev.message = `Swapped for ${rep?.name ?? 'nothing'}.`;
          break;
        }
        case 'transmutation': {
          const t = ev.transmute!;
          run.deck = run.deck.map(cd => cd.rank === t.fromRank ? { ...cd, rank: t.toRank } : cd);
          ev.message = 'Your deck shimmers and changes.';
          break;
        }
        case 'recolor': {
          const r = ev.recolor!;
          run.deck = run.deck.map(cd => cd.suit === r.fromSuit ? { ...cd, suit: r.toSuit as Card['suit'] } : cd);
          ev.message = 'Your cards gleam with fresh paint.';
          break;
        }
        case 'shrine-of-life': {
          if (action.choiceId === 'pay') {
            if (run.money < BALANCE.shrineLifePrice) return run;
            run.money -= BALANCE.shrineLifePrice;
            run.lives += 1;
            ev.message = '+1 life. The candles flare.';
          } else {
            const bad = randomBadRelic(run.rng, run.relics);
            if (bad) run.relics.push(bad.id);
            run.lives += 1;
            ev.message = `+1 life, but ${bad?.name ?? 'a curse'} clings to you.`;
          }
          break;
        }
      }
      return run;
    }

    case 'DEV_SEED':
      if (!import.meta.env.DEV) return run;
      run.relics = action.relics;
      return run;

    case 'LEAVE_EVENT': {
      if (run.phase !== 'event' || !run.event) return run;
      const node = findNode(run.map, run.resultNodeId!);
      if (node) endNode(run, node);
      run.event = null;
      run.phase = 'map';
      return run;
    }
  }
  return run;
}

export { reachableNodes, bossById, eventDefFor };

/** Deep-clone mutable run state (round rules are shared by reference — they are
 *  computed once per round and treated as immutable). */
export function cloneRun(run: RunState): RunState {
  return {
    ...run,
    rng: { ...run.rng },
    deck: [...run.deck],
    relics: [...run.relics],
    visited: [...run.visited],
    map: {
      ...run.map,
      floors: run.map.floors.map(f => f.map(n => ({ ...n, edges: [...n.edges] }))),
    },
    bosses: [...run.bosses],
    round: run.round ? {
      ...run.round,
      columns: run.round.columns.map(c => [...c]),
      stock: [...run.round.stock],
      combo: [...run.round.combo],
      discard: [...run.round.discard],
    } : null,
    shop: run.shop ? {
      ...run.shop,
      relics: run.shop.relics.map(s => ({ ...s })),
      cards: run.shop.cards.map(s => ({ ...s })),
    } : null,
    event: run.event ? { ...run.event } : null,
    result: run.result ? { ...run.result } : null,
    stats: { ...run.stats },
  };
}
