import { chromium } from 'playwright-core';
const BASE = 'http://localhost:5173';
const SAVE_KEY = 'solitaire-roguelike-save-v2';
const b = await chromium.launch({ channel: 'msedge', headless: true });

async function runWithRelics(p, relics) {
  await p.goto(`${BASE}/?relics=${relics}`);
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.getByRole('button', { name: 'New Run' }).first().click();
  await p.waitForFunction(() => window.__run?.phase === 'map');
}
async function enterRound(p) {
  const id = await p.evaluate(() => window.__run.map.floors[0][0].id);
  await p.evaluate(i => window.__dispatch({ type: 'SELECT_NODE', nodeId: i }), id);
  await p.waitForFunction(() => window.__run.phase === 'round');
}
const tipBox = p => p.evaluate(() => {
  const t = document.querySelector('.tip-pop');
  if (!t) return null;
  const r = t.getBoundingClientRect();
  const cs = getComputedStyle(t);
  return { left: Math.round(r.left), top: Math.round(r.top), w: r.width, pos: cs.position,
    clipped: r.bottom > innerHeight || r.top < 0 || r.right > innerWidth || r.left < 0 };
});

// ---- 1280: click + hover relic tip in a round
{
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await runWithRelics(p, 'mirror,lucky-seven');
  await enterRound(p);
  await p.locator('.relic').first().click();          // click (pinned)
  await p.waitForTimeout(300);
  console.log('1280 click tip:', JSON.stringify(await tipBox(p)));
  await p.screenshot({ path: 'screenshots/1280x800-relic-tip-round.png' });
  // hover a second relic
  const n = await p.locator('.relic').count();
  if (n > 1) {
    await p.locator('.relic').nth(1).hover();
    await p.waitForTimeout(300);
    console.log('1280 hover tip:', JSON.stringify(await tipBox(p)));
    await p.mouse.move(400, 400); // move away → unpinned closes
    await p.waitForTimeout(200);
    console.log('1280 after-leave tip:', JSON.stringify(await tipBox(p)));
  }
  // toast: use a consumable → visible, then gone after ~3s
  await p.evaluate(k => {
    const s = JSON.parse(localStorage.getItem(k)); (s.run ?? s).consumables = ['refill'];
    localStorage.setItem(k, JSON.stringify(s));
  }, SAVE_KEY);
  await p.reload();
  await p.getByRole('button', { name: 'Continue Run' }).click();
  await p.waitForFunction(() => window.__run?.phase === 'round');
  await p.locator('.tray-btn').first().click();
  await p.waitForTimeout(150);
  await p.locator('.tray-pop button').filter({ hasText: 'Use' }).click();
  await p.waitForTimeout(200);
  console.log('toast visible:', await p.locator('.flash-toast').count(), await p.locator('.flash-toast').textContent());
  await p.screenshot({ path: 'screenshots/1280x800-toast.png' });
  await p.waitForTimeout(3200);
  const op = await p.evaluate(() => { const t = document.querySelector('.flash-toast'); return t ? getComputedStyle(t).opacity : 'gone'; });
  console.log('toast after 3s opacity:', op);
  await p.screenshot({ path: 'screenshots/1280x800-toast-gone.png' });
  await p.screenshot({ path: 'screenshots/1280x800-tray-dark.png' });
  // hover states
  await p.locator('button:not(:disabled)', { hasText: 'Draw' }).first().hover();
  await p.waitForTimeout(150);
  await p.screenshot({ path: 'screenshots/1280x800-hover-button.png', clip: { x: 0, y: 560, width: 1280, height: 240 } });
  const pc = p.locator('.column .card.playable').first();
  if (await pc.count()) { await pc.hover(); await p.waitForTimeout(150); }
  await p.screenshot({ path: 'screenshots/1280x800-hover-card.png' });
  await p.close();
}

// ---- map node hover at 1280
{
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await runWithRelics(p, 'mirror');
  await p.locator('.map-node.reachable').first().hover();
  await p.waitForTimeout(300);
  await p.screenshot({ path: 'screenshots/1280x800-hover-node.png' });
  await p.close();
}

// ---- 390: tap / tap-again / tap-outside
{
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await runWithRelics(p, 'mirror,lucky-seven');
  await enterRound(p);
  await p.locator('.relic').first().tap();
  await p.waitForTimeout(300);
  const t1 = await tipBox(p);
  console.log('390 tap tip:', JSON.stringify(t1));
  await p.screenshot({ path: 'screenshots/390x844-relic-tip-round.png' });
  await p.locator('.relic').first().tap();              // toggle off
  await p.waitForTimeout(250);
  console.log('390 after 2nd tap:', JSON.stringify(await tipBox(p)));
  await p.locator('.relic').first().tap();              // reopen
  await p.waitForTimeout(250);
  await p.locator('.columns').click({ position: { x: 30, y: 30 } }); // tap outside
  await p.waitForTimeout(250);
  console.log('390 after outside tap:', JSON.stringify(await tipBox(p)));
  // tray dark buttons shot
  await p.evaluate(k => {
    const s = JSON.parse(localStorage.getItem(k)); (s.run ?? s).consumables = ['shuffle', 'leap'];
    localStorage.setItem(k, JSON.stringify(s));
  }, SAVE_KEY);
  await p.reload();
  await p.getByRole('button', { name: 'Continue Run' }).click();
  await p.waitForFunction(() => window.__run?.phase === 'round');
  await p.screenshot({ path: 'screenshots/390x844-tray-dark.png' });
  await p.close();
}
await b.close();
console.log('DONE');
