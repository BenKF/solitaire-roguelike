import { describe, it } from 'vitest';
import { createRng } from './rng';
import { standardDeck } from './cards';
import { botRound } from './bot';
import { targetFor } from './rules';
import { BALANCE } from './balance';
import type { MapNode } from './map';

function percentile(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

function runSims(globalIndex: number, kind: MapNode['type'], n: number, bossId?: string) {
  const scores: number[] = [];
  let wins = 0;
  for (let i = 0; i < n; i++) {
    const rng = createRng(1000 + i * 7919);
    const node = {
      type: kind, modifier: null, bossId, globalIndex, floor: globalIndex,
    } as MapNode;
    const r = botRound(standardDeck(), node, [], rng);
    scores.push(r.score);
    if (r.success) wins++;
  }
  return { scores, winRate: wins / n };
}

describe('calibration sim (no-relic greedy bot)', () => {
  it('reports score distributions and win rates', () => {
    const N = 300;
    console.log('targetBase=%d growth=%s', BALANCE.targetBase, BALANCE.targetGrowth);
    const floor1 = runSims(0, 'round', N);
    console.log('floor1 (idx0) target=%d  p10=%d p15=%d p20=%d p25=%d median=%d p75=%d  winRate=%s',
      targetFor(0, 'round'), percentile(floor1.scores, 0.10), percentile(floor1.scores, 0.15),
      percentile(floor1.scores, 0.20), percentile(floor1.scores, 0.25),
      percentile(floor1.scores, 0.5), percentile(floor1.scores, 0.75),
      floor1.winRate.toFixed(3));
    const act2bossIdx = 1 * (BALANCE.floorsPerAct + 1) + BALANCE.floorsPerAct; // act2 boss = global 11
    const act2 = runSims(act2bossIdx, 'round', N);
    console.log('act2-boss-floor (idx%d) raw scores: median=%d p75=%d  bossTarget(x1.4)=%d',
      act2bossIdx, percentile(act2.scores, 0.5), percentile(act2.scores, 0.75),
      targetFor(act2bossIdx, 'boss'));
    for (const idx of [5, 11, 17]) {
      const r = runSims(idx, 'round', 100);
      console.log('idx%d roundTarget=%d median=%d p75=%d winRate=%s',
        idx, targetFor(idx, 'round'), percentile(r.scores, 0.5),
        percentile(r.scores, 0.75), r.winRate.toFixed(2));
    }
  }, 120_000);
});
