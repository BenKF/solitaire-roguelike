import { describe, it, expect } from 'vitest';
import { createRng, nextFloat } from './rng';
import { generateActMap, findNode, chooseBosses, BOSSES } from './map';
import { createShop, rerollShop, rerollCost, removeCost } from './shop';
import { BALANCE } from './balance';

function checkMapInvariants(seed: number) {
  const rng = createRng(seed);
  const bosses = chooseBosses(rng);
  for (let act = 0; act < BALANCE.acts; act++) {
    const map = generateActMap(rng, act, bosses[act]);
    const F = BALANCE.floorsPerAct;
    expect(map.floors.length).toBe(F + 1);
    // boss floor = single boss node
    expect(map.floors[F].length).toBe(1);
    expect(map.floors[F][0].type).toBe('boss');
    // floor 1 all rounds
    for (const n of map.floors[0]) expect(n.type).toBe('round');
    // edges only to next floor, non-crossing, all nodes reachable & have outgoing (except boss)
    for (let f = 0; f < F - 1; f++) {
      const incoming = new Set<string>();
      const edges: { a: number; b: number }[] = [];
      for (const n of map.floors[f]) {
        expect(n.edges.length).toBeGreaterThanOrEqual(1);
        for (const id of n.edges) {
          const t = findNode(map, id)!;
          expect(t.floor).toBe(f + 1);
          incoming.add(id);
          edges.push({ a: n.index, b: t.index });
        }
      }
      for (const n of map.floors[f + 1]) expect(incoming.has(n.id)).toBe(true);
      for (const e1 of edges) for (const e2 of edges) {
        if (e1.a === e2.a || e1.b === e2.b) continue;
        expect((e1.a - e2.a) * (e1.b - e2.b)).toBeGreaterThanOrEqual(0);
      }
    }
    // every last-floor node reaches the boss
    for (const n of map.floors[F - 1]) {
      expect(n.edges).toContain(map.floors[F][0].id);
    }
    // BFS: every node reachable from floor 0
    const seen = new Set<string>(map.floors[0].map(n => n.id));
    let frontier = map.floors[0];
    while (frontier.length) {
      const next: typeof frontier = [];
      for (const n of frontier) for (const id of n.edges) {
        if (!seen.has(id)) { seen.add(id); next.push(findNode(map, id)!); }
      }
      frontier = next;
    }
    for (const floor of map.floors) for (const n of floor) expect(seen.has(n.id)).toBe(true);
    // no miniboss on floor 1
    for (const n of map.floors[0]) expect(n.type).not.toBe('miniboss');
  }
  // bosses distinct
  expect(new Set(bosses).size).toBe(BALANCE.acts);
  for (const b of bosses) expect(BOSSES.some(x => x.id === b)).toBe(true);
}

describe('map generation', () => {
  it('satisfies invariants across 200 seeds', () => {
    for (let s = 1; s <= 200; s++) checkMapInvariants(s);
  });
});

describe('shop pricing', () => {
  it('reroll cost escalates within a shop and resets', () => {
    const rng = createRng(5);
    const shop = createShop(rng, []);
    expect(rerollCost(shop)).toBe(BALANCE.rerollBasePrice);
    rerollShop(rng, shop, []);
    expect(rerollCost(shop)).toBe(BALANCE.rerollBasePrice + BALANCE.rerollPriceStep);
    rerollShop(rng, shop, []);
    expect(rerollCost(shop)).toBe(BALANCE.rerollBasePrice + 2 * BALANCE.rerollPriceStep);
    const shop2 = createShop(rng, []);
    expect(rerollCost(shop2)).toBe(BALANCE.rerollBasePrice);
  });
  it('remove cost escalates per use', () => {
    expect(removeCost(0)).toBe(BALANCE.removeBasePrice);
    expect(removeCost(1)).toBe(BALANCE.removeBasePrice + BALANCE.removePriceStep);
    expect(removeCost(3)).toBe(BALANCE.removeBasePrice + 3 * BALANCE.removePriceStep);
  });
  it('shop does not offer owned or bad relics', () => {
    const rng = createRng(9);
    for (let i = 0; i < 50; i++) {
      const shop = createShop(rng, ['mirror', 'lucky-seven']);
      for (const s of shop.relics) {
        expect(['mirror', 'lucky-seven']).not.toContain(s.relic!.id);
        expect(s.relic!.rarity).not.toBe('bad');
      }
    }
  });
});

describe('rng determinism', () => {
  it('same seed produces same stream', () => {
    const a = createRng(123), b = createRng(123);
    for (let i = 0; i < 20; i++) expect(nextFloat(a)).toBe(nextFloat(b));
  });
  it('different seeds differ', () => {
    const a = createRng(1), b = createRng(2);
    expect(nextFloat(a)).not.toBe(nextFloat(b));
  });
});
