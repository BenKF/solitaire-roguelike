import { BALANCE } from './balance';
import type { Card } from './types';
import { standardDeck, makePackCard } from './cards';
import { createRng, nextFloat, nextInt, type Rng } from './rng';
import {
  generateActMap, findNode, reachableNodes, chooseBosses, bossById,
  type ActMap, type MapNode,
} from './map';
import { computeRoundRules } from './rules';
import {
  createRound, draw, playColumn, isRoundOver, finishRound,
  useShuffle, useFreeDraw, useJokerInfusion, useStep, useLeap, useRefill,
  type RoundState, type RoundResult,
} from './round';
import {
  createShop, rerollShop, rerollCost, removeCost, priceFor, CONSUMABLES,
  type ShopState, type ConsumableId,
} from './shop';
import {
  eventDefFor, randomRelicOfRarity, randomBadRelic, randomSwapRelic, randomLegendary, relicPool,
  rollTransmutation, rollRecolor,
} from './events';
import type { CardModifier } from './types';
import { RELIC_BY_ID } from './relics';

export type Phase =
  | 'map' | 'nodePreview' | 'round' | 'event' | 'result' | 'relicReward' | 'shop' | 'rest'
  | 'victory' | 'gameover';

export type DoorReward =
  | { kind: 'relic' }
  | { kind: 'money'; amount: number }
  | { kind: 'remove' };

export interface EventSession {
  eventId: string;
  transmute?: { fromRank: number; toRank: number };
  recolor?: { fromSuit: string; toSuit: string };
  altarRank?: number;
  packCards?: Card[];
  doors?: DoorReward[];
  message: string | null; // feedback after a choice
}

export type PickerMode =
  | 'remove' | 'upgrade' | 'copy' | 'alter'
  | 'purge' | 'duplicator' | 'secret-remove' | 'rest-upgrade';

export interface DeckPicker {
  mode: PickerMode;
  cardId?: number;       // alter: card chosen; rest-upgrade: card chosen
  step?: 'card' | 'modifier' | 'alter-apply';
  remaining?: number;    // purge / secret-remove
  removed?: number;      // cards removed so far (for messages)
}

export function pickerTitle(p: DeckPicker): string {
  switch (p.mode) {
    case 'remove': return 'Remove a card';
    case 'upgrade': return 'Upgrade a card';
    case 'copy': return 'Copy a card';
    case 'alter': return p.step === 'alter-apply' ? 'Alter it how?' : 'Alter a card';
    case 'purge': return `Remove up to ${p.remaining} card${p.remaining === 1 ? '' : 's'}`;
    case 'duplicator': return 'Copy a card';
    case 'secret-remove': return `Remove up to ${p.remaining} card${p.remaining === 1 ? '' : 's'}`;
    case 'rest-upgrade': return p.step === 'modifier' ? 'Choose an upgrade' : 'Upgrade a card';
  }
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
  /** persistent run-level relic state (e.g. phoenix used) */
  relicState: Record<string, number>;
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
  relicOfferDest: 'shop' | 'map';
  picker: DeckPicker | null;
  packOpen: number | null; // index into shop.packs
  consumables: ConsumableId[];
  practiceRound: boolean;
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
    relics: [], relicState: {}, money: BALANCE.startingMoney, lives: BALANCE.startingLives,
    act: 0, map, bosses, visited: [],
    phase: 'map', round: null, result: null, resultNodeId: null,
    shop: null, event: null, previewNodeId: null, relicOffers: [],
    relicOfferDest: 'shop', picker: null, packOpen: null,
    consumables: [], practiceRound: false, removeUses: 0, bossRetry: false,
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
  | { type: 'BUY_PACK'; index: number }
  | { type: 'PACK_PICK'; cardId: number }
  | { type: 'PACK_SKIP' }
  | { type: 'BUY_CONSUMABLE' }
  | { type: 'OPEN_SERVICE'; service: string }
  | { type: 'PICK_DECK_CARD'; cardId: number }
  | { type: 'ALTER_APPLY'; kind: 'suit'; suit: Card['suit'] }
  | { type: 'ALTER_APPLY'; kind: 'rank'; dir: 1 | -1 }
  | { type: 'CANCEL_PICKER' }
  | { type: 'DONE_PICKING' }
  | { type: 'REST_CHOICE'; choice: 'life' | 'upgrade' }
  | { type: 'REST_MODIFIER'; modifier: CardModifier }
  | { type: 'USE_CONSUMABLE'; index: number; column?: number; dir?: 1 | -1 }
  | { type: 'REROLL' }
  | { type: 'LEAVE_SHOP' }
  | { type: 'EVENT_CHOICE'; choiceId: string; swapRelicId?: string }
  | { type: 'EVENT_PICK_CARD'; cardId: number }
  | { type: 'EVENT_PICK_DOOR'; index: number }
  | { type: 'LEAVE_EVENT' }
  | { type: 'DEV_SEED'; relics: string[] };

function endNode(run: RunState, node: MapNode) {
  node.cleared = true;
  run.visited.push(node.id);
}

function afterShop(run: RunState) {
  run.shop = null;
  run.picker = null;
  run.packOpen = null;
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

function rollDoors(rng: Rng): DoorReward[] {
  const doors: DoorReward[] = [
    { kind: 'relic' },
    { kind: 'money', amount: BALANCE.secretRoomMoney },
    { kind: 'remove' },
  ];
  for (let i = doors.length - 1; i > 0; i--) {
    const j = nextInt(rng, 0, i);
    [doors[i], doors[j]] = [doors[j], doors[i]];
  }
  return doors;
}

function finishPurge(run: RunState) {
  const removed = run.picker?.removed ?? 0;
  run.picker = null;
  if (run.event) run.event.message = `Fed ${removed} card${removed === 1 ? '' : 's'} to the fire.`;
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
  const res = finishRound(run.round, run.money);
  run.result = res;
  run.money += res.reward;
  run.stats.moneyEarned += res.reward;
  run.stats.roundsPlayed += 1;
  if (res.success) run.stats.roundsWon += 1;
  else if (run.relics.includes('phoenix') && !run.relicState['phoenix']) {
    run.relicState['phoenix'] = 1;
    res.phoenixSaved = true;
  } else run.lives -= 1;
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
        if (ev.eventId === 'upgrade-altar') ev.altarRank = nextInt(run.rng, 1, 13);
        run.event = ev;
        run.phase = 'event';
        run.resultNodeId = node.id;
      } else if (node.type === 'rest') {
        run.phase = 'rest';
        run.resultNodeId = node.id;
      } else if (node.type === 'treasure') {
        const pool = relicPool(['common', 'rare'], run.relics);
        const offers: string[] = [];
        while (offers.length < 3 && pool.length > 0) {
          offers.push(pool.splice(nextInt(run.rng, 0, pool.length - 1), 1)[0].id);
        }
        if (offers.length > 0) {
          run.relicOffers = offers;
          run.relicOfferDest = 'map';
          run.phase = 'relicReward';
        } else {
          endNode(run, node);
        }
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
      if (run.practiceRound) {
        run.practiceRound = false;
        run.event = null;
        run.phase = 'map';
        return run;
      }
      run.shop = createShop(run.rng, run.relics);
      const node = run.resultNodeId ? findNode(run.map, run.resultNodeId) : null;
      if (run.result?.success && (node?.type === 'miniboss' || node?.type === 'boss')) {
        const pool = node.type === 'boss'
          ? relicPool(['legendary'], run.relics)
          : relicPool(['common', 'rare'], run.relics);
        const offers: string[] = [];
        while (offers.length < 3 && pool.length > 0) {
          offers.push(pool.splice(nextInt(run.rng, 0, pool.length - 1), 1)[0].id);
        }
        if (offers.length > 0) {
          run.relicOffers = offers;
          run.relicOfferDest = 'shop';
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
      const dest = run.relicOfferDest;
      run.relicOffers = [];
      if (dest === 'map') {
        const node = findNode(run.map, run.resultNodeId!);
        if (node) endNode(run, node);
        run.phase = 'map';
      } else {
        run.phase = 'shop';
      }
      return run;
    }

    case 'SKIP_RELIC': {
      if (run.phase !== 'relicReward') return run;
      const dest = run.relicOfferDest;
      run.relicOffers = [];
      if (dest === 'map') {
        const node = findNode(run.map, run.resultNodeId!);
        if (node) endNode(run, node);
        run.phase = 'map';
      } else {
        run.phase = 'shop';
      }
      return run;
    }

    case 'BUY_RELIC': {
      const shop = run.shop;
      const slot = shop?.relics[action.index];
      if (!shop || !slot || slot.sold) return run;
      const cost = priceFor(run, shop, `relics:${action.index}`, slot.price);
      if (run.money < cost) return run;
      run.money -= cost;
      slot.sold = true;
      run.relics.push(slot.relic.id);
      return run;
    }

    case 'BUY_PACK': {
      const shop = run.shop;
      const pack = shop?.packs[action.index];
      if (!shop || !pack || pack.sold) return run;
      const cost = priceFor(run, shop, `packs:${action.index}`, pack.price);
      if (run.money < cost) return run;
      run.money -= cost;
      pack.sold = true;
      run.packOpen = action.index;
      return run;
    }

    case 'PACK_PICK': {
      const pack = run.shop?.packs[run.packOpen ?? -1];
      if (!pack) return run;
      const card = pack.cards.find(c => c.id === action.cardId);
      if (!card) return run;
      run.deck.push(card);
      pack.cards = pack.cards.filter(c => c.id !== action.cardId);
      pack.picked += 1;
      const need = pack.pack === 'small' ? BALANCE.smallPackPicks : BALANCE.bigPackPicks;
      if (pack.picked >= need) run.packOpen = null;
      return run;
    }

    case 'PACK_SKIP':
      run.packOpen = null;
      return run;

    case 'BUY_CONSUMABLE': {
      const shop = run.shop;
      if (!shop || shop.consumable.sold || run.consumables.length >= BALANCE.consumableSlots) return run;
      const cost = priceFor(run, shop, 'consumable:0', shop.consumable.price);
      if (run.money < cost) return run;
      run.money -= cost;
      shop.consumable.sold = true;
      run.consumables.push(shop.consumable.consumable);
      return run;
    }

    case 'OPEN_SERVICE': {
      const shop = run.shop;
      if (!shop) return run;
      const i = shop.services.findIndex(sl => sl.service === action.service && !sl.sold);
      if (i < 0) return run;
      const slot = shop.services[i];
      const base = slot.service === 'remove' ? removeCost(run.removeUses) : slot.price;
      const cost = priceFor(run, shop, `services:${i}`, base);
      if (run.money < cost) return run;
      if (slot.service !== 'copy' && run.deck.length <= 1) return run;
      run.picker = { mode: slot.service, step: 'card' };
      return run;
    }

    case 'PICK_DECK_CARD': {
      const p = run.picker;
      if (!p) return run;
      const i = run.deck.findIndex(c => c.id === action.cardId);
      if (i < 0) return run;
      const card = run.deck[i];
      const charge = (mode: 'remove' | 'upgrade' | 'copy' | 'alter') => {
        const shop = run.shop;
        if (!shop) return false;
        const si = shop.services.findIndex(sl => sl.service === mode && !sl.sold);
        if (si < 0) return false;
        const base = mode === 'remove' ? removeCost(run.removeUses) : shop.services[si].price;
        const cost = priceFor(run, shop, `services:${si}`, base);
        if (run.money < cost) return false;
        run.money -= cost;
        shop.services[si].sold = true;
        if (mode === 'remove') run.removeUses += 1;
        return true;
      };
      switch (p.mode) {
        case 'remove':
          if (run.deck.length <= 1 || !charge('remove')) return run;
          run.deck.splice(i, 1);
          run.picker = null;
          return run;
        case 'upgrade': {
          const mod = run.shop!.serviceModifier;
          if (card.rank === 'joker' || card.modifier === mod || !charge('upgrade')) return run;
          run.deck[i] = { ...card, modifier: mod };
          run.picker = null;
          return run;
        }
        case 'copy':
          if (!charge('copy')) return run;
          run.deck.push({ ...card, id: run.deck.reduce((m, c) => Math.max(m, c.id), 0) + 1 });
          run.picker = null;
          return run;
        case 'alter':
          if (card.rank === 'joker' || !charge('alter')) return run;
          run.picker = { ...p, cardId: card.id, step: 'alter-apply' };
          return run;
        case 'purge':
          if (run.deck.length <= 1 || (p.remaining ?? 0) <= 0) return run;
          run.deck.splice(i, 1);
          run.picker = { ...p, remaining: (p.remaining ?? 1) - 1, removed: (p.removed ?? 0) + 1 };
          if (run.picker.remaining === 0) finishPurge(run);
          return run;
        case 'secret-remove': {
          if (run.deck.length <= 1 || (p.remaining ?? 0) <= 0) return run;
          run.deck.splice(i, 1);
          const np = { ...p, remaining: (p.remaining ?? 1) - 1, removed: (p.removed ?? 0) + 1 };
          if (np.remaining === 0) {
            run.picker = null;
            if (run.event) run.event.message = `Burned ${np.removed} card${np.removed === 1 ? '' : 's'} from your deck.`;
          } else run.picker = np;
          return run;
        }
        case 'duplicator': {
          run.deck.push({ ...card, id: run.deck.reduce((m, c) => Math.max(m, c.id), 0) + 1 });
          run.picker = null;
          if (run.event) run.event.message = 'Duplicated a card.';
          return run;
        }
        case 'rest-upgrade':
          if (card.rank === 'joker') return run;
          run.picker = { ...p, cardId: card.id, step: 'modifier' };
          return run;
      }
      return run;
    }

    case 'ALTER_APPLY': {
      const p = run.picker;
      if (!p || p.mode !== 'alter' || p.step !== 'alter-apply' || p.cardId == null) return run;
      const i = run.deck.findIndex(c => c.id === p.cardId);
      if (i < 0) return run;
      const card = run.deck[i];
      if (card.rank === 'joker') return run;
      if (action.kind === 'suit') {
        if (action.suit === card.suit) return run;
        run.deck[i] = { ...card, suit: action.suit };
      }
      else run.deck[i] = { ...card, rank: ((card.rank - 1 + action.dir) % 13 + 13) % 13 + 1 };
      run.picker = null;
      return run;
    }

    case 'REST_MODIFIER': {
      const p = run.picker;
      if (!p || p.mode !== 'rest-upgrade' || p.step !== 'modifier' || p.cardId == null) return run;
      const i = run.deck.findIndex(c => c.id === p.cardId);
      if (i < 0 || run.deck[i].modifier === action.modifier) return run;
      run.deck[i] = { ...run.deck[i], modifier: action.modifier };
      run.picker = null;
      const node = findNode(run.map, run.resultNodeId!);
      if (node) endNode(run, node);
      run.phase = 'map';
      return run;
    }

    case 'REST_CHOICE': {
      if (run.phase !== 'rest') return run;
      if (action.choice === 'life') {
        run.lives += 1;
        const node = findNode(run.map, run.resultNodeId!);
        if (node) endNode(run, node);
        run.phase = 'map';
      } else {
        run.picker = { mode: 'rest-upgrade', step: 'card' };
      }
      return run;
    }

    case 'CANCEL_PICKER':
      run.picker = null;
      return run;

    case 'DONE_PICKING': {
      const p = run.picker;
      if (!p) return run;
      if (p.mode === 'purge') {
        finishPurge(run);
      } else if (p.mode === 'secret-remove') {
        run.picker = null;
        if (run.event) run.event.message = `Burned ${p.removed ?? 0} card${p.removed === 1 ? '' : 's'} from your deck.`;
      } else run.picker = null;
      return run;
    }

    case 'USE_CONSUMABLE': {
      if (run.phase !== 'round' || !run.round) return run;
      const id = run.consumables[action.index];
      if (!id) return run;
      let ok = false;
      switch (id) {
        case 'shuffle': ok = action.column != null && useShuffle(run.round, action.column); break;
        case 'free-draw': ok = useFreeDraw(run.round); break;
        case 'joker-infusion': ok = useJokerInfusion(run.round); break;
        case 'step': ok = action.dir != null && useStep(run.round, action.dir); break;
        case 'leap': ok = useLeap(run.round); break;
        case 'refill': ok = useRefill(run.round); break;
      }
      if (!ok) return run;
      run.consumables.splice(action.index, 1);
      if (run.round) run.round.flash = `${CONSUMABLES.find(c => c.id === id)!.name}: ${CONSUMABLE_USE_MSG[id]}`;
      settleRound(run);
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
        money: run.money, relics: run.relics, deckSize: run.deck.length,
        transmute: ev.transmute, recolor: ev.recolor, altarRank: ev.altarRank,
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
          if (!run.deck.some(cd => cd.rank === t.fromRank)) return run;
          run.deck = run.deck.map(cd => cd.rank === t.fromRank ? { ...cd, rank: t.toRank } : cd);
          ev.message = 'Your deck shimmers and changes.';
          break;
        }
        case 'recolor': {
          const r = ev.recolor!;
          if (!run.deck.some(cd => cd.suit === r.fromSuit)) return run;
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
        case 'card-sharp': {
          const stake = action.choiceId === 'bet10'
            ? BALANCE.cardSharpBet
            : Math.max(BALANCE.cardSharpMinHalf, Math.floor(run.money / 2));
          if (stake > run.money) return run;
          run.money -= stake;
          if (nextFloat(run.rng) < 0.5) {
            run.money += stake * 2;
            ev.message = `You win! +£${stake}.`;
          } else {
            ev.message = `You lose. −£${stake}.`;
          }
          break;
        }
        case 'wishing-well': {
          if (run.money < BALANCE.wishingWellPrice) return run;
          run.money -= BALANCE.wishingWellPrice;
          const relic = nextFloat(run.rng) < 0.5 ? randomRelicOfRarity(run.rng, 'common', run.relics) : null;
          if (relic) {
            run.relics.push(relic.id);
            ev.message = `The well returns ${relic.name}!`;
          } else ev.message = 'The coin vanishes into the dark. Nothing returns.';
          break;
        }
        case 'library': {
          ev.packCards = Array.from({ length: BALANCE.bigPackSize }, () => makePackCard(run.rng));
          break; // card pick resolves via EVENT_PICK_CARD
        }
        case 'purge': {
          if (run.money < BALANCE.purgePrice || run.deck.length <= 1) return run;
          run.money -= BALANCE.purgePrice;
          run.picker = { mode: 'purge', step: 'card', remaining: BALANCE.purgeMaxCards };
          break;
        }
        case 'cursed-chest': {
          const leg = randomLegendary(run.rng, run.relics);
          if (!leg) return run;
          run.relics.push(leg.id);
          const got: string[] = [leg.name];
          for (let i = 0; i < 2; i++) {
            const bad = randomBadRelic(run.rng, run.relics);
            if (bad) { run.relics.push(bad.id); got.push(bad.name); }
          }
          ev.message = `Received ${got.join(' and ')}.`;
          break;
        }
        case 'duplicator': {
          run.picker = { mode: 'duplicator', step: 'card' };
          break;
        }
        case 'upgrade-altar': {
          const r = ev.altarRank ?? 1;
          if (!run.deck.some(cd => cd.rank === r && !cd.modifier)) return run;
          let n = 0;
          run.deck = run.deck.map(cd => {
            if (cd.rank === r && !cd.modifier) { n += 1; return { ...cd, modifier: 'mult2' as CardModifier }; }
            return cd;
          });
          ev.message = n > 0 ? `${n} card${n === 1 ? '' : 's'} upgraded.` : 'No cards answered the altar.';
          break;
        }
        case 'practice-table': {
          run.practiceRound = true;
          const node = findNode(run.map, run.resultNodeId!);
          if (!node) return run;
          const rules = computeRoundRules(
            { relics: run.relics, seed: run.seed + node.globalIndex * 977 },
            { ...node, type: 'practice' },
          );
          run.round = createRound(run.deck, rules, run.rng);
          run.phase = 'round';
          return run;
        }
        case 'secret-room': {
          ev.doors = rollDoors(run.rng);
          break; // door pick resolves via EVENT_PICK_DOOR
        }
      }
      return run;
    }

    case 'EVENT_PICK_CARD': {
      const ev = run.event;
      if (run.phase !== 'event' || !ev || !ev.packCards) return run;
      const card = ev.packCards.find(c => c.id === action.cardId);
      if (!card) return run;
      run.deck.push(card);
      ev.packCards = undefined;
      ev.message = 'You slip the card into your deck.';
      return run;
    }

    case 'EVENT_PICK_DOOR': {
      const ev = run.event;
      if (run.phase !== 'event' || !ev || !ev.doors) return run;
      const door = ev.doors[action.index];
      if (!door) return run;
      ev.doors = undefined;
      switch (door.kind) {
        case 'money':
          run.money += BALANCE.secretRoomMoney;
          ev.message = `£${BALANCE.secretRoomMoney}. Not bad.`;
          break;
        case 'relic': {
          const relic = randomRelicOfRarity(
            run.rng,
            nextFloat(run.rng) < 0.5 ? 'common' : 'rare',
            run.relics,
          );
          if (relic) {
            run.relics.push(relic.id);
            ev.message = `${relic.name} gleams behind the door.`;
          } else ev.message = 'An empty pedestal. The relics are all spoken for.';
          break;
        }
        case 'remove':
          run.picker = { mode: 'secret-remove', step: 'card', remaining: 2 };
          break;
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
const CONSUMABLE_USE_MSG: Record<ConsumableId, string> = {
  'shuffle': 'column reshuffled!',
  'free-draw': 'the drawn card joins your combo!',
  'joker-infusion': 'a Joker joins your combo!',
  'step': 'a card joins your combo!',
  'leap': 'your next play may reach ±2!',
  'refill': 'columns refilled!',
};

const cloneCard = (c: Card): Card => ({ ...c });

/** Highest card id anywhere in a run (deck, round, shop packs, event offers). */
export function maxCardIdInRun(run: RunState): number {
  let max = 0;
  const scan = (cards: Card[] | undefined) => { if (cards) for (const c of cards) if (c.id > max) max = c.id; };
  scan(run.deck);
  if (run.round) {
    for (const col of run.round.columns) scan(col);
    scan(run.round.stock); scan(run.round.combo); scan(run.round.discard); scan(run.round.spent);
  }
  if (run.shop) for (const p of run.shop.packs) scan(p.cards);
  if (run.event) scan(run.event.packCards);
  return max;
}

export function cloneRun(run: RunState): RunState {
  return {
    ...run,
    rng: { ...run.rng },
    deck: run.deck.map(cloneCard),
    relics: [...run.relics],
    relicState: { ...run.relicState },
    relicOffers: [...run.relicOffers],
    consumables: [...run.consumables],
    visited: [...run.visited],
    map: {
      ...run.map,
      floors: run.map.floors.map(f => f.map(n => ({ ...n, edges: [...n.edges] }))),
    },
    bosses: [...run.bosses],
    round: run.round ? {
      ...run.round,
      columns: run.round.columns.map(c => c.map(cloneCard)),
      stock: run.round.stock.map(cloneCard),
      combo: run.round.combo.map(cloneCard),
      discard: run.round.discard.map(cloneCard),
      rng: { ...run.round.rng },
      relicState: { ...run.round.relicState },
      spent: run.round.spent.map(cloneCard),
      bankedCombos: run.round.bankedCombos.map(b => ({ ...b })),
      columnsCleared: [...run.round.columnsCleared],
      hiddenCardIds: [...run.round.hiddenCardIds],
      triggers: [...run.round.triggers],
      flash: run.round.flash,
    } : null,
    shop: run.shop ? {
      ...run.shop,
      relics: run.shop.relics.map(s => ({ ...s })),
      packs: run.shop.packs.map(s => ({ ...s, cards: s.cards.map(c => ({ ...c })) })),
      services: run.shop.services.map(s => ({ ...s })),
      consumable: { ...run.shop.consumable },
    } : null,
    event: run.event ? {
      ...run.event,
      packCards: run.event.packCards?.map(cloneCard),
      doors: run.event.doors?.map(d => ({ ...d })),
    } : null,
    result: run.result ? { ...run.result } : null,
    stats: { ...run.stats },
  };
}
