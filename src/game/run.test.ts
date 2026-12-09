import { describe, it, expect } from 'vitest';
import { newRun, reducer, cloneRun, type RunState } from './run';
import { findNode } from './map';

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
