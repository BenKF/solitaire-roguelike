# Solitaire Roguelike

A Balatro × Slay the Spire × golf-solitaire roguelike. Clear columns of cards by
playing consecutive ranks onto a running combo (Points × Mult), beat each floor's
target score, buy relics and cards in the shop, and climb 3 acts to the final boss.

## Commands

```sh
npm install     # install deps (pinned)
npm run dev     # dev server
npm test        # vitest unit tests + calibration sim
npm run build   # typecheck (tsc --noEmit) + production build to dist/
npm run sim     # run only the balance calibration sim
```

## Deploy to GitHub Pages

The workflow in `.github/workflows/deploy.yml` builds and deploys `dist/` on every
push to `main`. To enable it:

1. Push this repo to GitHub.
2. Repo **Settings → Pages → Source: GitHub Actions**.
3. Push to `main` (or run the workflow manually). The site appears at
   `https://<you>.github.io/<repo>/` — `vite.config.ts` uses `base: './'` so
   project pages work out of the box.

## Layout

- `src/game/` — pure TypeScript game logic (round engine, map gen, shop, events,
  relics, run reducer, seeded RNG, balance constants). No React.
- `src/ui/` — React components. State lives in a `useReducer` + autosave to
  `localStorage`.

## Credits

Emoji graphics: Noto Emoji by Google (Apache License 2.0) — see THIRD_PARTY_NOTICES.md.
