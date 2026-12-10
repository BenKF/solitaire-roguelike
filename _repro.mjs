// Repro: Joker Infusion "nothing happened" — real browser flows.
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:5173';
const SAVE_KEY = 'solitaire-roguelike-save-v2';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ERR:', m.text()); });
page.on('pageerror', e => console.log('PAGEERR:', e.message));

async function newRun() {
  await page.goto(BASE);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'New Run' }).first().click();
  await page.waitForFunction(() => window.__run?.phase === 'map');
}
const dispatch = a => page.evaluate(x => window.__dispatch(x), a);
const dump = tag => page.evaluate(t => {
  const r = window.__run;
  return { tag: t, phase: r.phase, combo: r.round?.combo.map(c => `${c.rank}#${c.id}`), consumables: r.consumables };
}, tag).then(d => console.log('DUMP', JSON.stringify(d)));

async function giveInfusionInRound() {
  // enter first round node
  const id = await page.evaluate(() => window.__run.map.floors[0][0].id);
  await dispatch({ type: 'SELECT_NODE', nodeId: id });
  await page.waitForFunction(() => window.__run.phase === 'round');
  // craft save: add consumable, reload, continue
  await page.evaluate(k => {
    const p = JSON.parse(localStorage.getItem(k));
    (p.run ?? p).consumables = ['joker-infusion'];
    localStorage.setItem(k, JSON.stringify(p));
  }, SAVE_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Continue Run' }).click();
  await page.waitForFunction(() => window.__run?.phase === 'round');
}

async function useViaUI(tag) {
  await dump(`${tag}-before`);
  await page.locator('.tray-btn').first().click();
  await page.waitForTimeout(200);
  const useBtn = page.locator('.tray-pop button').filter({ hasText: 'Use' });
  if (await useBtn.count()) await useBtn.click();
  await page.waitForTimeout(300);
  await dump(`${tag}-after`);
  const dom = await page.evaluate(() => ({
    comboDom: [...document.querySelectorAll('.combo-row .card')].map(c => c.textContent),
    scrollW: document.querySelector('.combo-row')?.scrollWidth,
    clientW: document.querySelector('.combo-row')?.clientWidth,
    scrollL: document.querySelector('.combo-row')?.scrollLeft,
    dupeKeys: (() => { const ids = [...document.querySelectorAll('.combo-row .card')]; return ids.length; })(),
  }));
  console.log('DOM', JSON.stringify(dom));
  await page.screenshot({ path: `screenshots/repro-${tag}.png` });
}

// (a) fresh run + injected consumable (reload before use)
await newRun();
await giveInfusionInRound();
await useViaUI('a-fresh');

// (b) second reload after the use (nextId reset → collision path)
await page.evaluate(k => {
  const p = JSON.parse(localStorage.getItem(k));
  (p.run ?? p).consumables = ['joker-infusion'];
  localStorage.setItem(k, JSON.stringify(p));
}, SAVE_KEY);
await page.reload();
await page.getByRole('button', { name: 'Continue Run' }).click();
await page.waitForFunction(() => window.__run?.phase === 'round');
await useViaUI('b-reloaded');

// (c) long combo then infusion
await page.evaluate(() => {
  const r = window.__run;
  const cards = [];
  let idc = 900;
  for (let rk = 1; rk <= 13 && cards.length < 12; rk++) {
    cards.push({ id: idc++, rank: rk === 13 ? 1 : rk + 1, suit: 'spades' });
  }
  r.round.combo = cards;
  (p => p)(0);
});
await page.evaluate(k => {
  const p = JSON.parse(localStorage.getItem(k));
  const s = p.run ?? p;
  s.consumables = ['joker-infusion'];
  // also make the round combo long in the save for a render check
  let idc = 900;
  s.round.combo = Array.from({ length: 12 }, (_, i) => ({ id: idc++, rank: (i % 13) + 1, suit: 'spades' }));
  localStorage.setItem(k, JSON.stringify(p));
}, SAVE_KEY);
await page.reload();
await page.getByRole('button', { name: 'Continue Run' }).click();
await page.waitForFunction(() => window.__run?.phase === 'round');
await useViaUI('c-longcombo');

await browser.close();
