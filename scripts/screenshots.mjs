// Dev-only: drives system Edge against `npm run dev` to capture mobile screenshots
// and check for horizontal overflow. Usage: node scripts/screenshots.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const OUT = 'screenshots';
mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: '375x667', width: 375, height: 667 },
  { name: '390x844', width: 390, height: 844 },
  { name: '1280x800', width: 1280, height: 800 },
];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const problems = [];

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
  const overflow = await page.evaluate(() => {
    const d = document.documentElement;
    const x = d.scrollWidth > window.innerWidth + 1 ? `${d.scrollWidth}>${window.innerWidth}w` : null;
    const y = d.scrollHeight > window.innerHeight + 1 ? `${d.scrollHeight}>${window.innerHeight}h` : null;
    return x || y ? { x, y } : null;
  });
  if (overflow) problems.push(`${name}: page overflow ${JSON.stringify(overflow)}`);
  console.log('shot', name, overflow ? `OVERFLOW ${JSON.stringify(overflow)}` : 'ok');
}

async function newRun(page, extra = '') {
  await page.goto(`${BASE}/${extra}`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'New Run' }).first().click();
  await page.waitForFunction(() => window.__run?.phase === 'map');
}

const dispatch = (page, action) =>
  page.evaluate(a => window.__dispatch(a), action);
const phase = (page) => page.evaluate(() => window.__run.phase);

/** Play a round greedily via dispatches until it resolves to result/gameover. */
async function playRoundOut(page) {
  for (let i = 0; i < 500; i++) {
    const st = await page.evaluate(() => {
      const r = window.__run;
      if (r.phase !== 'round' || !r.round) return { phase: r.phase };
      const cols = r.round.columns;
      const active = r.round.combo[r.round.combo.length - 1];
      const rules = r.round.rules;
      const match = (a, b) => {
        if (!a || !b) return false;
        if (a.rank === 'joker' || b.rank === 'joker') return true;
        if (a.rank === b.rank) return rules.allowSameRank;
        const d = Math.abs(a.rank - b.rank);
        return d === 1 || d === 12;
      };
      for (let i = 0; i < cols.length; i++) {
        const top = cols[i][cols[i].length - 1];
        if (top && match(active, top)) return { phase: 'round', move: i };
      }
      return { phase: 'round', move: -1, stock: r.round.stock.length };
    });
    if (st.phase !== 'round') return st.phase;
    if (st.move >= 0) await dispatch(page, { type: 'PLAY_COLUMN', column: st.move });
    else if (st.stock > 0) await dispatch(page, { type: 'DRAW' });
    else await page.waitForTimeout(100);
  }
  return phase(page);
}

for (const vp of VIEWPORTS) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  await page.goto(BASE);
  await shot(page, `${vp.name}-title`);

  // map
  await newRun(page);
  await shot(page, `${vp.name}-map`);

  // round (5 columns)
  await page.evaluate(() => {
    const r = window.__run;
    const id = r.map.floors[0][0].id;
    window.__dispatch({ type: 'SELECT_NODE', nodeId: id });
  });
  await page.waitForFunction(() => window.__run.phase === 'round');
  await shot(page, `${vp.name}-round`);

  // deck modal
  await page.getByRole('button', { name: /Deck \(/ }).click();
  await shot(page, `${vp.name}-deck`);
  await page.getByRole('button', { name: 'Close' }).click();

  // play out the round → result → shop
  const endPhase = await playRoundOut(page);
  if (endPhase === 'result') {
    await shot(page, `${vp.name}-result`);
    await dispatch(page, { type: 'CONTINUE_RESULT' });
    await page.waitForFunction(() => window.__run.phase === 'shop');
    await shot(page, `${vp.name}-shop`);
    await dispatch(page, { type: 'LEAVE_SHOP' });
  } else {
    problems.push(`${vp.name}: round ended in ${endPhase} (no result/shop shot)`);
    if (endPhase === 'gameover') await shot(page, `${vp.name}-gameover`);
  }

  // event: rewrite save so a reachable node is an event, reload, continue.
  // Wait for React's autosave effect to flush first, or it overwrites the edit.
  await page.waitForFunction(() => {
    const sv = localStorage.getItem('solitaire-roguelike-save-v1');
    return sv && JSON.parse(sv).phase === 'map';
  });
  await page.waitForTimeout(400);
  const eventNodeId = await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('solitaire-roguelike-save-v1'));
    const flat = save.map.floors.flat();
    const reachable = save.visited.length === 0
      ? save.map.floors[0]
      : flat.filter(n => (flat.find(m => m.id === save.visited[save.visited.length - 1])?.edges ?? []).includes(n.id));
    const target = reachable[0];
    target.type = 'event';
    target.eventId = 'shrine-of-life';
    localStorage.setItem('solitaire-roguelike-save-v1', JSON.stringify(save));
    return target.id;
  });
  await page.reload();
  await page.getByRole('button', { name: 'Continue Run' }).click();
  await dispatch(page, { type: 'SELECT_NODE', nodeId: eventNodeId });
  await page.waitForTimeout(300);
  const dbg = await page.evaluate(id => {
    const r = window.__run;
    const flat = r.map.floors.flat();
    const last = flat.find(n => n.id === r.visited[r.visited.length - 1]);
    return { phase: r.phase, visited: r.visited, reach: r.visited.length === 0 ? r.map.floors[0].map(n => n.id) : last?.edges, node: flat.find(n => n.id === id) };
  }, eventNodeId);
  if (dbg.phase !== 'event') console.log('EVENT DEBUG', JSON.stringify(dbg));
  await page.waitForFunction(() => window.__run.phase === 'event');
  await shot(page, `${vp.name}-event`);
  await page.getByRole('button', { name: /take a random bad relic/i }).click();
  await shot(page, `${vp.name}-event-outcome`);
  await page.getByRole('button', { name: 'Continue' }).click();

  // relicReward: craft a save mid-reward-flow and reload into it
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('solitaire-roguelike-save-v1'));
    const mb = save.map.floors.flat().find(n => n.type === 'miniboss')
      ?? save.map.floors[1][0];
    mb.type = 'miniboss'; mb.bossId = 'mist'; mb.modifier = 'mist'; mb.cleared = true;
    save.phase = 'relicReward';
    save.relicOffers = ['lantern', 'mirror', 'lucky-seven'];
    save.result = { score: 1200, target: 750, success: true, stockLeft: 5, reward: 35, winBonus: 25, miniboss: true };
    save.resultNodeId = mb.id;
    save.round = null; save.event = null;
    save.shop = { relics: [], cards: [], rerolls: 0 };
    localStorage.setItem('solitaire-roguelike-save-v1', JSON.stringify(save));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Continue Run' }).click();
  await page.waitForFunction(() => window.__run.phase === 'relicReward');
  await shot(page, `${vp.name}-relicReward`);

  // 6-column round via Extra Column relic (dev param)
  await newRun(page, '?relics=extra-column,lantern');
  await page.evaluate(() => {
    const r = window.__run;
    window.__dispatch({ type: 'SELECT_NODE', nodeId: r.map.floors[0][0].id });
  });
  await page.waitForFunction(() => window.__run.phase === 'round');
  const nCols = await page.evaluate(() => window.__run.round.columns.length);
  console.log(`${vp.name}: columns with extra-column =`, nCols);
  if (nCols !== 6) problems.push(`${vp.name}: expected 6 columns, got ${nCols}`);
  await shot(page, `${vp.name}-round-6col`);

  await page.close();
}

await browser.close();
if (problems.length) {
  console.log('\nPROBLEMS:\n' + problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log('\nAll screenshots captured, no horizontal overflow detected.');
}
