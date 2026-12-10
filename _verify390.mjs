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
