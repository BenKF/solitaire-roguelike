import { BALANCE } from './balance';
import type { Rng } from './rng';
import { nextFloat, nextInt, pick, shuffle } from './rng';

export type NodeType = 'round' | 'event' | 'miniboss' | 'boss' | 'rest' | 'treasure' | 'practice';
export type NodeModifier =
  | 'fog' | 'double-down' | 'shackle' | 'unlucky-sevens' | 'blind-column'
  | 'mist' | 'narrow-table'
  | 'pit-boss' | 'countdown' | 'suit-lock' | 'croupier' | 'high-stakes'
  | 'royal-court' | 'no-wrap' | 'time-bandit'
  | 'short-stack' | 'fog-patch' | 'shackled-cards'
  | null;

export interface MapNode {
  id: string;
  floor: number; // 0..floorsPerAct (last = boss)
  index: number; // position within floor
  type: NodeType;
  modifier: NodeModifier;
  bossId?: string;
  eventId?: string;
  globalIndex: number; // act*6+floor — for target scaling
  edges: string[]; // node ids on next floor
  cleared: boolean;
}

export interface ActMap {
  act: number;
  floors: MapNode[][]; // floors[5] = [bossNode]
  bossId: string;
}

export interface BossDef { id: string; name: string; modifier: NodeModifier; twist: string; whale?: boolean }
export const BOSSES: BossDef[] = [
  { id: 'whale', name: 'The Whale', modifier: null, twist: 'A huge score target.', whale: true },
  { id: 'fog', name: 'The Fog', modifier: 'fog', twist: 'Only the top card of each column is visible.' },
  { id: 'double-down', name: 'Double Down', modifier: 'double-down', twist: 'Every draw draws 2 cards; the first is burned.' },
  { id: 'shackle', name: 'The Shackle', modifier: 'shackle', twist: 'All cards in one column are disabled.' },
  { id: 'unlucky-sevens', name: 'Unlucky Sevens', modifier: 'unlucky-sevens', twist: 'All 7s are disabled.' },
  { id: 'blind-column', name: 'Blind Column', modifier: 'blind-column', twist: 'One column shows only its top card.' },
  { id: 'pit-boss', name: 'The Pit Boss', modifier: 'pit-boss', twist: 'Every 5 cards played, a draw-pile card lands on a random column.' },
  { id: 'countdown', name: 'Countdown', modifier: 'countdown', twist: 'The draw pile is capped at 15 cards.' },
  { id: 'suit-lock', name: 'Suit Lock', modifier: 'suit-lock', twist: 'A random suit is disabled.' },
  { id: 'croupier', name: 'The Croupier', modifier: 'croupier', twist: 'Every 3 draws, a draw-pile card lands on a random column.' },
  { id: 'high-stakes', name: 'High Stakes', modifier: 'high-stakes', twist: 'Combos under 3 cards score nothing.' },
  { id: 'royal-court', name: 'Royal Court', modifier: 'royal-court', twist: 'J, Q and K are disabled.' },
  { id: 'no-wrap', name: 'No Wrap', modifier: 'no-wrap', twist: 'Kings and Aces do not wrap.' },
  { id: 'time-bandit', name: 'Time Bandit', modifier: 'time-bandit', twist: 'Combos cap at 3 cards.' },
  { id: 'dealer', name: 'The Dealer', modifier: null, twist: 'Three phases. Three twists. The final table.' },
];
export const MINIBOSSES: BossDef[] = [
  { id: 'mist', name: 'Mist', modifier: 'mist', twist: 'Only the top 4 cards of each column are visible.' },
  { id: 'narrow-table', name: 'Narrow Table', modifier: 'narrow-table', twist: 'One fewer column — columns run deeper.' },
  { id: 'short-stack', name: 'Short Stack', modifier: 'short-stack', twist: 'The draw pile starts 5 cards short.' },
  { id: 'fog-patch', name: 'Fog Patch', modifier: 'fog-patch', twist: 'Two random columns show only their top card.' },
  { id: 'shackled-cards', name: 'Shackled Cards', modifier: 'shackled-cards', twist: 'Five random cards are disabled this round.' },
];

export function bossById(id: string): BossDef {
  return [...BOSSES, ...MINIBOSSES].find(b => b.id === id)!;
}

export const EVENT_IDS = [
  'devils-bargain', 'relic-swap', 'transmutation', 'recolor', 'shrine-of-life',
  'card-sharp', 'wishing-well', 'library', 'purge', 'cursed-chest',
  'duplicator', 'upgrade-altar', 'practice-table', 'secret-room',
] as const;
export type EventId = typeof EVENT_IDS[number];

export function chooseBosses(rng: Rng): string[] {
  const pool = BOSSES.filter(b => b.id !== 'dealer').map(b => b.id);
  shuffle(rng, pool);
  const picks = pool.slice(0, BALANCE.acts - 1);
  picks.push('dealer'); // act 3 boss is always The Dealer
  return picks;
}

function nodeTypeFor(rng: Rng, floor: number): NodeType {
  if (floor === 0) return 'round';
  const w = BALANCE.nodeWeights;
  const r = nextFloat(rng);
  let acc = w.round;
  if (r < acc) return 'round';
  acc += w.event;
  if (r < acc) return 'event';
  acc += w.miniboss;
  if (r < acc) return 'miniboss';
  acc += w.rest;
  if (r < acc) return 'rest';
  return 'treasure';
}

interface RawEdge { from: number; to: number }

function genEdges(rng: Rng, cur: number, nxt: number): RawEdge[] {
  const edges: RawEdge[] = [];
  const primary: number[] = new Array(cur).fill(-1);
  for (let j = 0; j < nxt; j++) {
    const lo = Math.floor((j * cur) / nxt);
    const hi = Math.floor(((j + 1) * cur) / nxt) - 1;
    const p = nextInt(rng, lo, Math.max(lo, hi));
    edges.push({ from: p, to: j });
    if (primary[p] === -1 || nextFloat(rng) < 0.5) primary[p] = j;
    else primary[p] = Math.max(primary[p], j);
  }
  for (let i = 0; i < cur; i++) {
    if (primary[i] === -1) {
      const j = Math.min(nxt - 1, Math.floor((i * nxt) / cur));
      edges.push({ from: i, to: j });
      primary[i] = j;
    }
  }
  for (let i = 0; i < cur; i++) {
    if (nextFloat(rng) < 0.6) {
      const first = primary[i];
      let upper = nxt - 1;
      for (let k = i + 1; k < cur; k++) {
        if (primary[k] !== -1) { upper = primary[k]; break; }
      }
      if (first < upper) {
        edges.push({ from: i, to: nextInt(rng, first + 1, upper) });
      }
    }
  }
  return edges;
}

function edgesCross(edges: RawEdge[]): boolean {
  for (const a of edges) for (const b of edges) {
    if (a.from === b.from || a.to === b.to) continue;
    if ((a.from - b.from) * (a.to - b.to) < 0) return true;
  }
  return false;
}

export function generateActMap(rng: Rng, act: number, bossId: string): ActMap {
  const F = BALANCE.floorsPerAct;
  const floors: MapNode[][] = [];
  const counts: number[] = [];
  for (let f = 0; f < F; f++) {
    counts.push(nextInt(rng, BALANCE.minNodesPerFloor, BALANCE.maxNodesPerFloor));
  }
  for (let f = 0; f < F; f++) {
    const nodes: MapNode[] = [];
    for (let i = 0; i < counts[f]; i++) {
      const type = nodeTypeFor(rng, f);
      const node: MapNode = {
        id: `a${act}-f${f}-n${i}`,
        floor: f, index: i, type,
        modifier: null,
        globalIndex: act * (F + 1) + f,
        edges: [], cleared: false,
      };
      if (type === 'miniboss') {
        const mb = pick(rng, MINIBOSSES);
        node.bossId = mb.id;
        node.modifier = mb.modifier;
      } else if (type === 'event') {
        node.eventId = pick(rng, EVENT_IDS);
      }
      nodes.push(node);
    }
    floors.push(nodes);
  }
  // the floor just before the boss always has at least one rest node
  const lastFloor = floors[F - 1];
  if (!lastFloor.some(n => n.type === 'rest')) {
    const n = pick(rng, lastFloor);
    n.type = 'rest';
    n.bossId = undefined;
    n.eventId = undefined;
    n.modifier = null;
  }
  for (let f = 0; f < F - 1; f++) {
    let edges = genEdges(rng, counts[f], counts[f + 1]);
    let guard = 0;
    while (edgesCross(edges) && guard++ < 50) edges = genEdges(rng, counts[f], counts[f + 1]);
    if (edgesCross(edges)) {
      edges = [];
      for (let i = 0; i < counts[f]; i++) {
        edges.push({ from: i, to: Math.min(counts[f + 1] - 1, Math.floor((i * counts[f + 1]) / counts[f])) });
      }
      for (let j = 0; j < counts[f + 1]; j++) {
        if (!edges.some(e => e.to === j)) edges.push({ from: Math.min(counts[f] - 1, j), to: j });
      }
    }
    const seen = new Set<string>();
    for (const e of edges) {
      const key = `${e.from}->${e.to}`;
      if (seen.has(key)) continue;
      seen.add(key);
      floors[f][e.from].edges.push(`a${act}-f${f + 1}-n${e.to}`);
    }
  }
  const boss = BOSSES.find(b => b.id === bossId)!;
  const bossNode: MapNode = {
    id: `a${act}-f${F}-boss`, floor: F, index: 0, type: 'boss',
    modifier: boss.modifier, bossId: boss.id,
    globalIndex: act * (F + 1) + F,
    edges: [], cleared: false,
  };
  for (const n of floors[F - 1]) n.edges.push(bossNode.id);
  floors.push([bossNode]);
  return { act, floors, bossId };
}

export function findNode(map: ActMap, id: string): MapNode | null {
  for (const floor of map.floors) for (const n of floor) if (n.id === id) return n;
  return null;
}

/** Nodes the player may currently click. */
export function reachableNodes(map: ActMap, visited: string[]): MapNode[] {
  if (visited.length === 0) return map.floors[0];
  const last = findNode(map, visited[visited.length - 1]);
  if (!last) return map.floors[0];
  return last.edges.map(id => findNode(map, id)!).filter(Boolean);
}
