# Agent notes

- `npm install` — deps are pinned; do not add `latest`/`*` ranges.
- `npm run dev` — Vite dev server.
- `npm test` — vitest: unit tests in `src/game/*.test.ts` plus the calibration
  sim (`src/game/sim.test.ts`, prints measured bot score percentiles/win-rates).
- `npm run sim` — only the calibration sim.
- `npm run build` — `tsc --noEmit` then `vite build` → `dist/`.
- All tunable numbers live in `src/game/balance.ts`. If you change round rules,
  re-run `npm run sim` and recalibrate `targetBase`/`targetGrowth`.
- `src/game/` must stay framework-free and `Math.random`-free — all randomness
  goes through the seeded mulberry32 in `src/game/rng.ts` (state carried in the
  run for reproducibility/autosave).
- `RoundRules` (src/game/rules.ts) is computed once per round via
  `computeRoundRules`; the round engine reads rules only, never relic ids.
- GitHub Pages deploys via `.github/workflows/deploy.yml` (Source: GitHub Actions).
- `IDEAS.md` tracks every approved/dropped idea by ID — update statuses when implementing.
