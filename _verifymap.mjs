import { chromium } from 'playwright-core';
const BASE = 'http://localhost:5173';
const b = await chromium.launch({ channel: 'msedge', headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto(BASE);
await p.evaluate(() => localStorage.clear());
await p.reload();
await p.getByRole('button', { name: 'New Run' }).first().click();
await p.waitForFunction(() => window.__run?.phase === 'map');

const measure = sel => p.evaluate(s => {
  const n = document.querySelector(s);
  if (!n) return null;
  const r = n.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
}, sel);

// pick: a reachable node (floor 0), a locked node, the boss node
const ids = await p.evaluate(() => {
  const flat = window.__run.map.floors.flat();
  const reach = window.__run.map.floors[0];
  return {
    reach: reach[0].id,
    locked: (flat.find(n => n.id !== reach[0].id && n.floor > 0 && n.type !== 'boss') ?? flat[1]).id,
    boss: (flat.find(n => n.type === 'boss') ?? flat[flat.length - 1]).id,
  };
});
console.log('ids', JSON.stringify(ids));

for (const [label, id] of Object.entries(ids)) {
  const sel = `[data-node-id="${id}"]`;
  const before = await measure(sel);
  await p.locator(sel).hover();
  await p.waitForTimeout(200);
  const hover = await measure(sel);
  await p.mouse.down();
  await p.waitForTimeout(150);
  const down = await measure(sel);
  await p.mouse.up();
  await p.waitForTimeout(150);
  const up = await measure(sel);
  const d = (a, c) => ({ dx: +(c.x - a.x).toFixed(1), dy: +(c.y - a.y).toFixed(1) });
  console.log(label, 'hover', JSON.stringify(d(before, hover)), 'down', JSON.stringify(d(before, down)), 'up', JSON.stringify(d(before, up)));
  await p.locator('body').click({ position: { x: 5, y: 750 } }); // close any popover
  await p.waitForTimeout(150);
}

// edge endpoint vs node centre while hovered
const edgeCheck = await p.evaluate(() => {
  const reach = document.querySelectorAll('.map-node.reachable');
  if (!reach.length) return 'no reachable';
  const n = reach[0];
  const r = n.getBoundingClientRect();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const lines = [...document.querySelectorAll('svg line, svg path')];
  let best = null;
  for (const l of lines) {
    const b2 = l.getBoundingClientRect();
    // endpoint distance heuristic: line bbox corner nearest centre
    const pts = [[b2.x, b2.y], [b2.x + b2.width, b2.y], [b2.x, b2.y + b2.height], [b2.x + b2.width, b2.y + b2.height]];
    for (const [x, y] of pts) {
      const d = Math.hypot(x - cx, y - cy);
      if (!best || d < best.d) best = { d: +d.toFixed(1) };
    }
  }
  return best;
});
await p.locator('.map-node.reachable').first().hover();
await p.waitForTimeout(200);
const edgeHover = await p.evaluate(() => {
  const n = document.querySelector('.map-node.reachable');
  const r = n.getBoundingClientRect();
  return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
});
console.log('edge-nearest', JSON.stringify(edgeCheck), 'hovered-centre', JSON.stringify(edgeHover));

// tip anchors while a node is hovered
await p.locator('.map-node.reachable').first().click();
await p.waitForTimeout(300);
const tip = await p.evaluate(() => {
  const t = document.querySelector('.tip-pop');
  const n = document.querySelector('.map-node.reachable');
  if (!t) return null;
  const tr = t.getBoundingClientRect(), nr = n.getBoundingClientRect();
  return { tipTop: Math.round(tr.top), tipCx: Math.round(tr.x + tr.width / 2),
    nodeCx: Math.round(nr.x + nr.width / 2), nodeBottom: Math.round(nr.bottom),
    inView: tr.top >= 0 && tr.bottom <= innerHeight && tr.left >= 0 && tr.right <= innerWidth };
});
console.log('hovered-node tip:', JSON.stringify(tip));
await p.screenshot({ path: 'screenshots/1280x800-hover-node.png' });
await b.close();
console.log('DONE');
