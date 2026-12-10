import { describe, it, expect } from 'vitest';
import { newRun, reducer, cloneRun, type RunState } from './run';
import { findNode } from './map';
import { RELIC_BY_ID } from './relics';

function runWithEvent(eventId: string): RunState {
  const run = newRun(42);
  const node = run.map.floors[1][0]; // any act-1 node to mark cleared
  run.phase = 'event';
  run.event = { eventId, message: null };
  run.resultNodeId = node.id;
  return run;
}

describe('event flow', () => {
  it('choice sets message and stays on event; continue clears node to map', () => {
    let run = runWithEvent('devils-bargain');
    const nodeId = run.resultNodeId!;
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'accept' });
    expect(run.phase).toBe('event');
    expect(run.event?.message).toBeTruthy();
    // node not yet cleared
    expect(findNode(run.map, nodeId)!.cleared).toBe(false);
    // further choices ignored while message shown
    const relicCount = run.relics.length;
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'accept' });
    expect(run.relics.length).toBe(relicCount);
    // continue → map, node cleared
    run = reducer(cloneRun(run), { type: 'LEAVE_EVENT' });
    expect(run.phase).toBe('map');
    expect(run.event).toBeNull();
    expect(findNode(run.map, nodeId)!.cleared).toBe(true);
    expect(run.visited).toContain(nodeId);
  });

  it('leave before choosing also clears the node', () => {
    let run = runWithEvent('shrine-of-life');
    const nodeId = run.resultNodeId!;
    run = reducer(cloneRun(run), { type: 'LEAVE_EVENT' });
    expect(run.phase).toBe('map');
    expect(findNode(run.map, nodeId)!.cleared).toBe(true);
  });

  it('shrine pay choice is disabled without funds', () => {
    let run = runWithEvent('shrine-of-life');
    run.money = 0;
    const lives = run.lives;
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'pay' });
    expect(run.lives).toBe(lives);
    expect(run.event?.message).toBeNull();
    // relic option still works
    run = reducer(cloneRun(run), { type: 'EVENT_CHOICE', choiceId: 'relic' });
    expect(run.lives).toBe(lives + 1);
    expect(run.event?.message).toBeTruthy();
  });
});

function runOnNode(mutate: (n: ReturnType<typeof findNode>) => void): RunState {
  let run = newRun(42);
  const node = run.map.floors[0][0];
  mutate(node);
  run.phase = 'map';
  run = reducer(cloneRun(run), { type: 'SELECT_NODE', nodeId: node.id });
  if (run.phase === 'nodePreview') run = reducer(cloneRun(run), { type: 'ENTER_NODE' });
  return run;
}

/** Force the round to an immediate win/loss and settle it. */
function settle(run: RunState, score: number): RunState {
  run.round!.roundScore = score;
  run.round!.columns = run.round!.columns.map(() => []);
  return reducer(cloneRun(run), { type: 'PLAY_COLUMN', column: 0 });
}

describe('mini-boss rewards', () => {
  function winMiniboss(): RunState {
    let run = runOnNode(n => {
      n!.type = 'miniboss';
      n!.bossId = 'mist';
      n!.modifier = 'mist';
    });
    run = settle(run, 99999);
    return reducer(cloneRun(run), { type: 'CONTINUE_RESULT' });
  }

  it('mini-boss win: +£25, result → relicReward with 3 eligible relics → claim → shop', () => {
    let run = runOnNode(n => { n!.type = 'miniboss'; n!.bossId = 'mist'; n!.modifier = 'mist'; });
    run = settle(run, 99999);
    expect(run.phase).toBe('result');
    expect(run.result!.success).toBe(true);
    expect(run.result!.reward).toBe(run.result!.stockLeft * 2 + 25);
    run = reducer(cloneRun(run), { type: 'CONTINUE_RESULT' });
    expect(run.phase).toBe('relicReward');
    expect(run.relicOffers.length).toBe(3);
    expect(new Set(run.relicOffers).size).toBe(3);
    for (const id of run.relicOffers) {
      expect(RELIC_BY_ID[id].rarity).not.toBe('bad');
      expect(run.relics).not.toContain(id);
    }
    const pick = run.relicOffers[0];
    run = reducer(cloneRun(run), { type: 'CLAIM_RELIC', relicId: pick });
    expect(run.phase).toBe('shop');
    expect(run.relics).toContain(pick);
    expect(run.relicOffers).toEqual([]);
  });

  it('skip → shop with no relic added', () => {
    let run = winMiniboss();
    expect(run.phase).toBe('relicReward');
    const before = run.relics.length;
    run = reducer(cloneRun(run), { type: 'SKIP_RELIC' });
    expect(run.phase).toBe('shop');
    expect(run.relics.length).toBe(before);
  });

  it('mini-boss loss → no relicReward phase', () => {
    let run = runOnNode(n => { n!.type = 'miniboss'; n!.bossId = 'mist'; n!.modifier = 'mist'; });
    run = settle(run, 0);
    expect(run.result!.success).toBe(false);
    run = reducer(cloneRun(run), { type: 'CONTINUE_RESULT' });
    expect(run.phase).toBe('shop');
    expect(run.relicOffers).toEqual([]);
  });

  it('normal round win gives £10 bonus and no relicReward', () => {
    let run = runOnNode(() => {});
    run = settle(run, 99999);
    expect(run.result!.reward).toBe(run.result!.stockLeft * 2 + 10);
    run = reducer(cloneRun(run), { type: 'CONTINUE_RESULT' });
    expect(run.phase).toBe('shop');
  });

  it('boss win gives £10 bonus and a legendary relicReward', () => {
    let run = runOnNode(n => { n!.type = 'boss'; n!.bossId = 'fog'; n!.modifier = 'fog'; });
    run = settle(run, 99999);
    expect(run.result!.reward).toBe(run.result!.stockLeft * 2 + 10);
    run = reducer(cloneRun(run), { type: 'CONTINUE_RESULT' });
    expect(run.phase).toBe('relicReward');
    expect(run.relicOffers.length).toBe(3);
    for (const id of run.relicOffers) {
      expect(RELIC_BY_ID[id].rarity).toBe('legendary');
    }
    const claimed = run.relicOffers[0];
    run = reducer(cloneRun(run), { type: 'CLAIM_RELIC', relicId: claimed });
    expect(run.phase).toBe('shop');
    expect(run.relics).toContain(claimed);
  });
});

describe('relic state plumbing (A7/A8)', () => {
  it('run and round carry relicState; status(ctx) reads it', () => {
    let run = runOnNode(() => {});
    expect(run.relicState).toEqual({});
    expect(run.round!.relicState).toEqual({});
    expect(run.round!.rng).toBeDefined();
    // fake relic status reading run-level state
    const fake = {
      status: (ctx: { run: { relicState: Record<string, number> } }) => ({
        counter: String(ctx.run.relicState['fake'] ?? 0),
        spent: (ctx.run.relicState['fake'] ?? 0) > 0,
      }),
    };
    expect(fake.status({ run: { relicState: {} } })).toEqual({ counter: '0', spent: false });
    expect(fake.status({ run: { relicState: { fake: 1 } } })).toEqual({ counter: '1', spent: true });
    // cloneRun preserves the new fields
    run.relicState.phoenix = 1;
    run.round!.relicState.echo = 3;
    const c = cloneRun(run);
    expect(c.relicState.phoenix).toBe(1);
    expect(c.round!.relicState.echo).toBe(3);
    expect(c.round!.rng.state).toBe(run.round!.rng.state);
  });
});
