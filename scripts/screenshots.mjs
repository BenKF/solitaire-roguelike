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

const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
async function shot(page, name) {
  if (ONLY && !ONLY.test(name)) return;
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
  await page.locator('.link-btn').click();
  await page.waitForTimeout(200);
  await shot(page, `${vp.name}-title-credits`);
  await page.getByRole('button', { name: 'Close' }).click();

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
  await page.locator('.deck-btn').click();
  await shot(page, `${vp.name}-deck`);
  await page.locator('.suit-cards .card').first().click();
  await page.waitForTimeout(200);
  await shot(page, `${vp.name}-deck-card-info`);
  await page.locator('.card-info button').filter({ hasText: 'Cancel' }).click();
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
    const sv = localStorage.getItem('solitaire-roguelike-save-v2');
    if (!sv) return false;
    const p = JSON.parse(sv);
    return (p.run ?? p).phase === 'map';
  });
  await page.waitForTimeout(400);
  const eventNodeId = await page.evaluate(() => {
    const payload = JSON.parse(localStorage.getItem('solitaire-roguelike-save-v2'));
    const save = payload.run ?? payload;
    const flat = save.map.floors.flat();
    const reachable = save.visited.length === 0
      ? save.map.floors[0]
      : flat.filter(n => (flat.find(m => m.id === save.visited[save.visited.length - 1])?.edges ?? []).includes(n.id));
    const target = reachable[0];
    target.type = 'event';
    target.eventId = 'shrine-of-life';
    localStorage.setItem('solitaire-roguelike-save-v2', JSON.stringify(payload));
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

  // ---------- crafted-save helper (v2 {savedAt, run} payload) ----------
  const SAVE_KEY = 'solitaire-roguelike-save-v2';
  const REACHABLE = `(save => {
    const flat = save.map.floors.flat();
    if (!save.visited.length) return save.map.floors[0].map(n => n.id);
    const last = flat.find(n => n.id === save.visited[save.visited.length - 1]);
    return last ? last.edges : [];
  })`;
  async function craftSave(mutateSrc) {
    // Wait until the autosaved payload reflects live run state (visited+phase
    // can lag behind a fresh endNode), or our mutation lands on stale data.
    await page.waitForFunction(k => {
      const raw = localStorage.getItem(k);
      if (!raw || !window.__run) return false;
      const save = (JSON.parse(raw).run) ?? JSON.parse(raw);
      return save.phase === window.__run.phase
        && JSON.stringify(save.visited) === JSON.stringify(window.__run.visited);
    }, SAVE_KEY);
    await page.waitForTimeout(150);
    await page.evaluate(([k, src]) => {
      const payload = JSON.parse(localStorage.getItem(k));
      const save = payload.run ?? payload;
      (0, eval)(src)(save);
      localStorage.setItem(k, JSON.stringify(payload));
    }, [SAVE_KEY, `(${mutateSrc})`]);
    await page.reload();
    await page.getByRole('button', { name: 'Continue Run' }).click();
    await page.waitForFunction(() => window.__run?.phase);
  }
  async function reachableNodeId(predSrc) {
    return page.evaluate(([rsrc, psrc]) => {
      const r = window.__run;
      const flat = r.map.floors.flat();
      const reach = (0, eval)(rsrc)(r);
      const node = flat.find(n => reach.includes(n.id) && !n.cleared && (0, eval)(psrc)(n));
      return node?.id ?? null;
    }, [REACHABLE, `(${predSrc})`]);
  }

  // relicReward: cleared miniboss + won result → CONTINUE_RESULT yields offers
  await craftSave(`save => {
    const flat = save.map.floors.flat();
    const mb = flat.find(n => n.type === 'miniboss') ?? save.map.floors[1][0];
    mb.type = 'miniboss'; mb.bossId = 'mist'; mb.modifier = 'mist'; mb.cleared = true;
    save.money = 500;
    save.phase = 'result';
    save.result = { score: 1200, target: 750, success: true, stockLeft: 5, reward: 45, winBonus: 25, miniboss: true };
    save.resultNodeId = mb.id;
    save.round = null; save.event = null; save.shop = null;
    save.relicOffers = []; save.relicOfferDest = 'shop'; save.picker = null; save.packOpen = null;
    save.consumables = save.consumables ?? [];
  }`);
  await page.waitForFunction(() => window.__run.phase === 'result');
  await dispatch(page, { type: 'CONTINUE_RESULT' });
  await page.waitForFunction(() => window.__run.phase === 'relicReward');
  await shot(page, `${vp.name}-relicReward`);
  const offer0 = await page.evaluate(() => window.__run.relicOffers[0]);
  await dispatch(page, { type: 'CLAIM_RELIC', relicId: offer0 });
  await page.waitForFunction(() => window.__run.phase === 'shop');
  await shot(page, `${vp.name}-shop-packs`);

  // pack modal
  await dispatch(page, { type: 'BUY_PACK', index: 0 });
  await page.waitForFunction(() => window.__run.packOpen === 0);
  await shot(page, `${vp.name}-pack-modal`);
  await page.locator('.pack-cards .card').first().click();
  await page.waitForTimeout(200);
  await shot(page, `${vp.name}-pack-popup`);
  await page.locator('.card-info button').filter({ hasText: 'Cancel' }).click();
  await dispatch(page, { type: 'PACK_SKIP' });

  // big pack: stage 2 picks, then a 3rd popup shows disabled Select (Q24)
  await dispatch(page, { type: 'BUY_PACK', index: 1 });
  await page.waitForFunction(() => window.__run.packOpen === 1);
  for (const n of [0, 1]) {
    await page.locator('.pack-cards .card').nth(n).click();
    await page.waitForTimeout(150);
    await page.locator('.card-info button').filter({ hasText: 'Take' }).click();
    await page.waitForTimeout(150);
  }
  await page.locator('.pack-cards .card').nth(2).click();
  await page.waitForTimeout(200);
  await shot(page, `${vp.name}-pack-limit`);
  await page.locator('.card-info button').filter({ hasText: 'Cancel' }).click();
  await dispatch(page, { type: 'PACK_SKIP' });
  await page.waitForFunction(() => window.__run.packOpen === null);
  await shot(page, `${vp.name}-shop-sold`);

  // buy the consumable, then use the tray in the next round
  await dispatch(page, { type: 'BUY_CONSUMABLE' });
  await dispatch(page, { type: 'LEAVE_SHOP' });
  await page.waitForFunction(() => window.__run.phase === 'map');
  await craftSave(`save => {
    const flat = save.map.floors.flat();
    const reach = (${REACHABLE})(save);
    if (!flat.some(x => reach.includes(x.id) && !x.cleared && x.type === 'round')) {
      const n = flat.find(x => reach.includes(x.id));
      if (n) { n.type = 'round'; n.bossId = undefined; n.eventId = undefined; n.cleared = false; }
    }
  }`);
  const nextRound = await reachableNodeId(`n => n.type === 'round'`);
  if (!nextRound) {
    const dbg = await page.evaluate(() => {
      const r = window.__run;
      const flat = r.map.floors.flat();
      const last = flat.find(n => n.id === r.visited[r.visited.length - 1]);
      return { phase: r.phase, visited: r.visited, lastFound: !!last, reach: last ? last.edges : null };
    });
    console.log('NEXTROUND DEBUG', JSON.stringify(dbg));
    throw new Error('no reachable round node');
  }
  await dispatch(page, { type: 'SELECT_NODE', nodeId: nextRound });
  try {
    await page.waitForFunction(() => window.__run.phase === 'round', null, { timeout: 8000 });
  } catch {
    const dbg = await page.evaluate(([id, k]) => {
      const r = window.__run;
      const flat = r.map.floors.flat();
      const last = flat.find(n => n.id === r.visited[r.visited.length - 1]);
      const node = flat.find(n => n.id === id);
      const sv = JSON.parse(localStorage.getItem(k));
      const save = sv.run ?? sv;
      return { phase: r.phase, id, node: node && { type: node.type, cleared: node.cleared }, tail: r.visited[r.visited.length-1], reach: last ? last.edges : null, saveTail: save.visited[save.visited.length-1], savePhase: save.phase };
    }, [nextRound, SAVE_KEY]);
    console.log('ROUNDWAIT DEBUG', JSON.stringify(dbg));
    throw new Error('round wait failed');
  }
  await shot(page, `${vp.name}-consumable-tray`);
  if (await page.locator('.tray-btn').count()) {
    await page.locator('.tray-btn').first().click();
    await page.waitForTimeout(200);
    await shot(page, `${vp.name}-consumable-pop`);
    await page.getByRole('button', { name: 'Cancel' }).click();
  }

  // rest node
  await craftSave(`save => {
    const flat = save.map.floors.flat();
    const reach = (${REACHABLE})(save);
    const n = flat.find(x => reach.includes(x.id));
    if (n) { n.type = 'rest'; n.bossId = undefined; n.eventId = undefined; n.cleared = false; }
  }`);
  const restId = await reachableNodeId(`n => n.type === 'rest'`);
  if (restId) {
    await dispatch(page, { type: 'SELECT_NODE', nodeId: restId });
    await page.waitForFunction(() => window.__run.phase === 'rest');
    await shot(page, `${vp.name}-rest`);
    await dispatch(page, { type: 'REST_CHOICE', choice: 'life' });
    await page.waitForFunction(() => window.__run.phase === 'map');
  } else problems.push(`${vp.name}: no rest node`);

  // secret room event
  await craftSave(`save => {
    const flat = save.map.floors.flat();
    const reach = (${REACHABLE})(save);
    const n = flat.find(x => reach.includes(x.id));
    if (n) { n.type = 'event'; n.eventId = 'secret-room'; n.cleared = false; }
  }`);
  const secretId = await reachableNodeId(`n => n.type === 'event'`);
  if (secretId) {
    await dispatch(page, { type: 'SELECT_NODE', nodeId: secretId });
    try {
      await page.waitForFunction(() => window.__run.phase === 'event', null, { timeout: 8000 });
    } catch {
      const dbg = await page.evaluate(id => {
        const r = window.__run;
        const flat = r.map.floors.flat();
        const last = flat.find(n => n.id === r.visited[r.visited.length - 1]);
        const node = flat.find(n => n.id === id);
        return { phase: r.phase, secretId: id, node: node && { type: node.type, eventId: node.eventId, cleared: node.cleared }, lastVisited: r.visited[r.visited.length - 1], reach: last ? last.edges : null };
      }, secretId);
      console.log('SECRET DEBUG', JSON.stringify(dbg));
      throw new Error('secret event wait failed');
    }
    await dispatch(page, { type: 'EVENT_CHOICE', choiceId: 'door' });
    await page.waitForTimeout(300);
    await shot(page, `${vp.name}-secret-room`);
    await dispatch(page, { type: 'EVENT_PICK_DOOR', index: 0 });
    await page.waitForTimeout(300);
    await shot(page, `${vp.name}-secret-outcome`);
    // picker may have opened (remove reward) — close it, then leave
    if (await page.evaluate(() => !!window.__run.picker)) {
      await dispatch(page, { type: 'DONE_PICKING' });
    }
    await page.waitForTimeout(200);
    await dispatch(page, { type: 'LEAVE_EVENT' });
    await page.waitForFunction(() => window.__run.phase === 'map');
  } else problems.push(`${vp.name}: no event node for secret room`);

  // joker infusion before/after + consumable disabled Use (leap already active)
  await craftSave(`save => {
    const flat = save.map.floors.flat();
    const reach = (${REACHABLE})(save);
    const n = flat.find(x => reach.includes(x.id));
    if (n) { n.type = 'round'; n.bossId = undefined; n.eventId = undefined; n.cleared = false; }
    save.consumables = ['joker-infusion', 'leap', 'leap'];
  }`);
  const infuseRound = await reachableNodeId(`n => n.type === 'round'`);
  if (infuseRound) {
    await dispatch(page, { type: 'SELECT_NODE', nodeId: infuseRound });
    await page.waitForFunction(() => window.__run.phase === 'round');
    await shot(page, `${vp.name}-infuse-before`);
    await dispatch(page, { type: 'USE_CONSUMABLE', index: 0 });
    await page.waitForFunction(() => window.__run.round.combo.some(c => c.rank === 'joker'));
    await shot(page, `${vp.name}-infuse-after`);
    // use one leap, then open the other — Use must be disabled with a reason
    await dispatch(page, { type: 'USE_CONSUMABLE', index: 0 });
    await page.waitForTimeout(250);
    await page.locator('.tray-btn').first().click();
    await page.waitForTimeout(200);
    await shot(page, `${vp.name}-consumable-disabled`);
    await page.locator('.tray-pop button').filter({ hasText: 'Cancel' }).click();
  } else problems.push(`${vp.name}: no round node for infusion`);

  // Q30: Reverse consumable — column order flips, bottom card on top
  await craftSave(`save => {
    const flat = save.map.floors.flat();
    const reach = (${REACHABLE})(save);
    const n = flat.find(x => reach.includes(x.id));
    if (n) { n.type = 'round'; n.bossId = undefined; n.eventId = undefined; n.cleared = false; }
    save.consumables = ['reverse'];
  }`);
  const revRound = await reachableNodeId(`n => n.type === 'round'`);
  if (revRound) {
    await dispatch(page, { type: 'SELECT_NODE', nodeId: revRound });
    await page.waitForFunction(() => window.__run.phase === 'round');
    const before = await page.evaluate(() => window.__run.round.columns[0].map(c => c.id));
    await shot(page, `${vp.name}-reverse-before`);
    await dispatch(page, { type: 'USE_CONSUMABLE', index: 0, column: 0 });
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => window.__run.round.columns[0].map(c => c.id));
    if (JSON.stringify(after) !== JSON.stringify([...before].reverse())) {
      problems.push(`${vp.name}: reverse did not reverse column 0 (${before} -> ${after})`);
    }
    await shot(page, `${vp.name}-reverse-after`);
  } else problems.push(`${vp.name}: no round node for reverse`);

  // deck picker modal (pinned header/footer) + alter step with current suit disabled
  await craftSave(`save => {
    save.phase = 'map';
    save.round = null; save.event = null;
    save.picker = { mode: 'alter', step: 'card' };
  }`);
  await shot(page, `${vp.name}-deck-picker`);
  await craftSave(`save => {
    save.picker = {
      mode: 'alter', step: 'alter-apply',
      cardId: save.deck.find(c => c.rank !== 'joker').id,
    };
  }`);
  await shot(page, `${vp.name}-alter-modal`);
  await dispatch(page, { type: 'CANCEL_PICKER' });

  // The Dealer: make the act boss reachable and enter it (phase banner visible)
  await craftSave(`save => {
    const bossFloor = save.map.floors[save.map.floors.length - 1];
    const boss = bossFloor[0];
    boss.bossId = 'dealer'; boss.modifier = null; boss.cleared = false;
    const prevFloor = save.map.floors[save.map.floors.length - 2];
    const feeder = prevFloor[0];
    feeder.cleared = true;
    if (!feeder.edges.includes(boss.id)) feeder.edges = [boss.id];
    save.visited = [feeder.id];
    save.phase = 'map';
    save.round = null; save.event = null; save.shop = null; save.result = null;
    save.picker = null; save.packOpen = null;
  }`);
  await page.waitForFunction(() => window.__run.phase === 'map');
  const bossId = await reachableNodeId(`n => n.type === 'boss'`);
  if (bossId) {
    await dispatch(page, { type: 'SELECT_NODE', nodeId: bossId });
    await dispatch(page, { type: 'ENTER_NODE' });
    await page.waitForFunction(() => window.__run.phase === 'round');
    await page.waitForTimeout(300);
    await shot(page, `${vp.name}-dealer`);
  } else problems.push(`${vp.name}: dealer boss not reachable`);

  // map popover on a LOCKED mini-boss (mutate save if the act has none)
  await craftSave(`save => {
    const flat = save.map.floors.flat();
    if (!flat.some(n => n.type === 'miniboss' && !n.cleared)) {
      const t = save.map.floors[1][save.map.floors[1].length - 1];
      t.type = 'miniboss'; t.bossId = 'narrow-table'; t.modifier = 'narrow-table'; t.cleared = false;
    }
    save.visited = [];
    save.phase = 'map';
    save.round = null; save.event = null; save.shop = null; save.result = null;
    save.picker = null; save.packOpen = null;
  }`);
  await page.waitForFunction(() => window.__run.phase === 'map');
  const evId = await page.evaluate(() => {
    const r = window.__run;
    const flat = r.map.floors.flat();
    const last = flat.find(n => n.id === r.visited[r.visited.length - 1]);
    const reach = r.visited.length === 0 ? r.map.floors[0].map(n => n.id) : last?.edges ?? [];
    const ev = flat.find(n => n.type === 'event' && !reach.includes(n.id) && !n.cleared)
      ?? flat.find(n => n.type === 'event');
    return ev.id;
  });
  await page.locator(`[data-node-id="${evId}"]`).click();
  await page.waitForTimeout(250);
  await shot(page, `${vp.name}-map-event-pop`);
  const mbId = await page.evaluate(() => {
    const r = window.__run;
    const flat = r.map.floors.flat();
    const last = flat.find(n => n.id === r.visited[r.visited.length - 1]);
    const reach = r.visited.length === 0 ? r.map.floors[0].map(n => n.id) : last?.edges ?? [];
    const mb = flat.find(n => n.type === 'miniboss' && !reach.includes(n.id) && !n.cleared)
      ?? flat.find(n => n.type === 'miniboss');
    return mb.id;
  });
  await page.locator(`[data-node-id="${mbId}"]`).click();
  await page.waitForTimeout(250);
  await shot(page, `${vp.name}-map-pop`);

  // relic tip open/closed on touch
  await newRun(page, '?relics=mirror');
  await page.locator('.relic').first().click();
  await page.waitForTimeout(200);
  await shot(page, `${vp.name}-relic-tip-open`);
  await page.locator('.relic').first().click();
  await page.waitForTimeout(200);
  await shot(page, `${vp.name}-relic-tip-closed`);

  // title with continue summary
  await page.goto(BASE);
  await page.reload();
  await shot(page, `${vp.name}-title-continue`);

  // 6-column round via Extra Column relic (dev param)
  await newRun(page, '?relics=extra-column,mirror');
  await page.evaluate(() => {
    const r = window.__run;
    window.__dispatch({ type: 'SELECT_NODE', nodeId: r.map.floors[0][0].id });
  });
  await page.waitForFunction(() => window.__run.phase === 'round');
  const nCols = await page.evaluate(() => window.__run.round.columns.length);
  console.log(`${vp.name}: columns with extra-column =`, nCols);
  if (nCols !== 6) problems.push(`${vp.name}: expected 6 columns, got ${nCols}`);
  await shot(page, `${vp.name}-round-6col`);

  // ---------- Q28: relic order + trigger visuals ----------
  await newRun(page, '?relics=sweeper,infinite-loop,jokers-wild,bottomless');
  await page.evaluate(() => {
    const r = window.__run;
    window.__dispatch({ type: 'SELECT_NODE', nodeId: r.map.floors[0][0].id });
  });
  await page.waitForFunction(() => window.__run.phase === 'round');
  const stepMove = () => page.evaluate(() => {
    const r = window.__run;
    if (r.phase !== 'round') return { phase: r.phase };
    const rd = r.round;
    const cols = rd.columns;
    const active = rd.combo[rd.combo.length - 1];
    const match = (a, b) => {
      if (!a || !b) return false;
      if (a.rank === 'joker' || b.rank === 'joker') return true;
      if (a.rank === b.rank) return rd.rules.allowSameRank;
      const d = Math.abs(a.rank - b.rank);
      return d === 1 || d === 12;
    };
    const cand = [];
    for (let i = 0; i < cols.length; i++) {
      const top = cols[i][cols[i].length - 1];
      if (top && match(active, top)) cand.push(i);
    }
    cand.sort((a, b) => cols[a].length - cols[b].length);
    return { phase: 'round', move: cand.length ? cand[0] : -1, stock: rd.stock.length };
  });
  const playUntil = async (predSrc, cap = 800) => {
    for (let i = 0; i < cap; i++) {
      const st = await stepMove();
      if (st.phase !== 'round') return false;
      if (st.move >= 0) await dispatch(page, { type: 'PLAY_COLUMN', column: st.move });
      else if (st.stock > 0) await dispatch(page, { type: 'DRAW' });
      else return false;
      const done = await page.evaluate(src => (0, eval)(src)(window.__run), `(${predSrc})`);
      if (done) return true;
    }
    return false;
  };
  const gotLoop = await playUntil(`r => (r.round.triggers || []).includes('infinite-loop')`);
  if (!gotLoop) problems.push(`${vp.name}: infinite-loop never triggered`);
  await page.waitForTimeout(300);
  await shot(page, `${vp.name}-loop-wild-1`);
  const gotWild = await playUntil(`r => (r.round.triggers || []).includes('jokers-wild')`);
  if (!gotWild) problems.push(`${vp.name}: jokers-wild never triggered`);
  await page.waitForTimeout(300);
  await shot(page, `${vp.name}-loop-wild-2`);

  // Q20 regression: each relic box renders exactly one icon svg (no dup on retrigger)
  const svgCounts = await page.$$eval('.relic-bar .relic', els => els.map(e => e.querySelectorAll('svg').length));
  if (svgCounts.length === 0 || svgCounts.some(n => n !== 1)) {
    problems.push(`${vp.name}: relic box svg counts = ${svgCounts.join(',')} (expected all 1)`);
  }
  await page.locator('.relic-bar').screenshot({ path: `${OUT}/${vp.name}-relic-box.png` });
  await page.locator('.deck-btn').screenshot({ path: `${OUT}/${vp.name}-hud-deck-btn.png` });

  await page.close();
}

await browser.close();
if (problems.length) {
  console.log('\nPROBLEMS:\n' + problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log('\nAll screenshots captured, no horizontal overflow detected.');
}
