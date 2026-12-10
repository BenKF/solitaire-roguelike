import { useEffect, useReducer, useState } from 'react';
import { reducer, cloneRun, newRun, maxCardIdInRun, type RunState, type Action } from './game/run';
import { setMinCardId } from './game/cards';
import { findNode } from './game/map';
import { computeRoundRules } from './game/rules';
import { Hud } from './ui/Hud';
import { MapView } from './ui/MapView';
import { RoundView } from './ui/RoundView';
import { ShopView, PackModal } from './ui/ShopView';
import { EventView } from './ui/EventView';
import { Modal } from './ui/Modal';
import { DeckModal } from './ui/DeckModal';
import { BALANCE } from './game/balance';
import { RELIC_BY_ID } from './game/relics';
import { GameIcon } from './ui/GameIcon';

const SAVE_KEY = 'solitaire-roguelike-save-v2';

interface SavePayload { savedAt: number | null; run: RunState }

function loadSave(): SavePayload | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // v2 wraps { savedAt, run }; tolerate the old bare-run format
    const savedAt: number | null = typeof parsed?.savedAt === 'number' ? parsed.savedAt : null;
    const run: RunState = parsed?.run ?? parsed;
    if (!run || typeof run.seed !== 'number' || !run.map) return null;
    // retired relic ids never survive a reload
    run.relics = (run.relics ?? []).filter(id => id !== 'lantern');
    run.relicOffers = (run.relicOffers ?? []).filter(id => id !== 'lantern');
    run.relicState = run.relicState ?? {};
    // retired consumable id: shuffle → reverse
    run.consumables = (run.consumables ?? []).map(id => (id as string) === 'shuffle' ? 'reverse' : id);
    if ((run.shop?.consumable?.consumable as string | undefined) === 'shuffle') run.shop!.consumable.consumable = 'reverse';
    if (run.shop) {
      run.shop.relics = (run.shop.relics ?? []).filter(s => s.relic?.id !== 'lantern');
    }
    setMinCardId(maxCardIdInRun(run) + 1);
    // round rules contain functions; recompute them after a reload
    if (run.phase === 'round' && run.round && run.resultNodeId) {
      const node = findNode(run.map, run.resultNodeId);
      if (!node) return null;
      run.round.rules = computeRoundRules(
        { relics: run.relics, seed: run.seed + node.globalIndex * 977 }, node);
    }
    return { savedAt, run };
  } catch {
    return null;
  }
}

type Screen = 'title' | 'game';

export default function App() {
  const [saved] = useState<SavePayload | null>(loadSave);
  const [run, dispatch] = useReducer((s: RunState, a: Action) => reducer(cloneRun(s), a), saved?.run ?? newRun());
  const [screen, setScreen] = useState<Screen>('title');
  const [showDeck, setShowDeck] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [showCredits, setShowCredits] = useState(false);

  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__run = run;
      (window as unknown as Record<string, unknown>).__dispatch = dispatch;
    }
  });

  useEffect(() => {
    if (run && screen === 'game') {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify({ savedAt: Date.now(), run })); } catch { /* ignore */ }
    }
  }, [run, screen]);

  if (screen === 'title' || !run) {
    return (
      <div className="app">
        <div className="screen">
          <div className="title-hero">
            <h1>Solitaire Roguelike</h1>
            <p>Clear the table. Build the deck. Beat the house.</p>
          </div>
          <div className="row">
            {saved && (
              <div style={{ textAlign: 'center' }}>
                <button onClick={() => setScreen('game')}>Continue Run</button>
                <div style={{ marginTop: 8, fontSize: 14, opacity: .9 }}>
                  Act {saved.run.act + 1} · Floor {Math.min(saved.run.visited.length + 1, BALANCE.floorsPerAct + 1)}
                  {' · '}{Array.from({ length: Math.max(0, saved.run.lives) }, (_, i) => <GameIcon key={i} name="red-heart" />)}
                  {' · '}£{saved.run.money}
                  {' · '}Deck {saved.run.deck.length}
                  {saved.run.relics.length > 0 && (
                    <span> · {saved.run.relics.map(id => RELIC_BY_ID[id] ? <GameIcon key={id} name={RELIC_BY_ID[id].icon} /> : null)}</span>
                  )}
                  {saved.savedAt && <div style={{ fontSize: 12, opacity: .7 }}>Saved {new Date(saved.savedAt).toLocaleString()}</div>}
                </div>
              </div>
            )}
            <button className={saved ? 'secondary' : ''} onClick={() => {
              if (saved && !confirmNew) { setConfirmNew(true); return; }
              localStorage.removeItem(SAVE_KEY);
              dispatch({ type: 'NEW_RUN' });
              if (import.meta.env.DEV) {
                const devRelics = new URLSearchParams(location.search).get('relics');
                if (devRelics) {
                  dispatch({ type: 'DEV_SEED', relics: devRelics.split(',').filter(Boolean) });
                }
              }
              setConfirmNew(false);
              setScreen('game');
            }}>
              {saved && confirmNew ? 'Really start over?' : 'New Run'}
            </button>
            {confirmNew && <button className="secondary" onClick={() => setConfirmNew(false)}>Cancel</button>}
            <div>
              <button className="link-btn" onClick={() => setShowCredits(true)}>Credits</button>
            </div>
            {showCredits && (
              <Modal title="Credits" onClose={() => setShowCredits(false)}
                className="card-info"
                footer={<button className="secondary" onClick={() => setShowCredits(false)}>Close</button>}>
                <p style={{ fontSize: 14, textAlign: 'center' }}>Emoji graphics: <b>Noto Emoji</b> by Google,<br />licensed under the Apache License 2.0.<br />Copyright 2013 Google LLC.</p>
              </Modal>
            )}
          </div>
          <div className="panel how-to" style={{ marginTop: 24 }}>
            <h3 style={{ marginTop: 0, color: 'var(--gold)' }}>How to play</h3>
            <ul>
              <li>Score points by making <b>combos</b> of consecutive cards. Draw from the draw pile if you get stuck.</li>
              <li>Tap the <b>top card of any column</b> if it's one higher or lower than your last combo card (K and A connect).</li>
              <li>Combo score = <b>Points × Mult</b>. Points are the card values added up; Mult goes up with every card you add.</li>
              <li>Drawing a card ends your combo and starts a new one.</li>
              <li>Beat the target score to win the round, or lose a life. Cards left in the draw pile earn you £.</li>
              <li>Spend £ on relics, card packs and consumables, then pick your path to the boss.</li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <Hud run={run} onShowDeck={() => setShowDeck(true)} />
      {run.phase === 'map' && <MapView map={run.map} visited={run.visited} dispatch={dispatch} />}
      {run.phase === 'round' && run.round && <RoundView round={run.round} consumables={run.consumables} dispatch={dispatch} />}
      {run.phase === 'event' && run.event && <EventView run={run} dispatch={dispatch} />}
      {run.phase === 'relicReward' && (
        <div className="screen">
          <div className="panel" style={{ textAlign: 'center' }}>
            <h2 style={{ color: 'var(--gold)', marginTop: 0 }}>Choose a relic</h2>
            <p>Take one as your spoils:</p>
            <div className="shop-grid">
              {run.relicOffers.map(id => {
                const r = RELIC_BY_ID[id];
                return (
                  <div className="shop-item" key={id}>
                    <div className="relic-icon"><GameIcon name={r.icon} size={1.6} /></div>
                    <b>{r.name}</b>
                    <div style={{ fontSize: 12, color: '#c9a94e' }}>{r.rarity}</div>
                    <div className="desc">{r.description}</div>
                    <button onClick={() => dispatch({ type: 'CLAIM_RELIC', relicId: id })}>Take</button>
                  </div>
                );
              })}
            </div>
            <div className="row">
              <button className="secondary" onClick={() => dispatch({ type: 'SKIP_RELIC' })}>Skip</button>
            </div>
          </div>
        </div>
      )}
      {run.phase === 'shop' && run.shop && <ShopView run={run} dispatch={dispatch} />}
      {run.phase === 'rest' && (
        <div className="screen">
          <div className="panel" style={{ textAlign: 'center' }}>
            <h2 style={{ color: 'var(--gold)', marginTop: 0 }}><GameIcon name="bed" /> Rest</h2>
            <p>A quiet fire. Catch your breath, or hone a card.</p>
            <div className="row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <button onClick={() => dispatch({ type: 'REST_CHOICE', choice: 'life' })}>Rest: +1 life</button>
              <button className="secondary" onClick={() => dispatch({ type: 'REST_CHOICE', choice: 'upgrade' })}>
                Upgrade a card (×2 Mult or +10 Points)
              </button>
            </div>
          </div>
        </div>
      )}
      {run.phase === 'result' && run.result && (
        <div className="screen">
          <div className="panel">
            <div className="result-big">{run.result.success ? 'Round Cleared' : 'Busted'}</div>
            {run.result.phoenixSaved && <p style={{ color: '#ffb347' }}><GameIcon name="phoenix" /> Phoenix saved you — no life lost.</p>}
            <div className="stat-line"><span>Score</span><span>{run.result.score}{run.result.target > 0 ? ` / ${run.result.target}` : ''}</span></div>
            <div className="stat-line"><span>Draw pile left</span><span>{run.result.stockLeft} (+£{run.result.stockLeft * BALANCE.rewardPerStockCard})</span></div>
            {run.result.success && (
              <div className="stat-line">
                <span>{run.result.miniboss ? 'Mini-boss bonus' : run.result.winBonus === BALANCE.bossWinBonus ? 'Boss bonus' : 'Win bonus'}</span>
                <span>+£{run.result.winBonus}</span>
              </div>
            )}
            {!run.result.success && !run.result.phoenixSaved && <div className="stat-line"><span>Life lost</span><span>−1 ♥</span></div>}
            <div className="stat-line"><span>Total earned</span><span>£{run.result.reward}</span></div>
            <div className="row"><button onClick={() => dispatch({ type: 'CONTINUE_RESULT' })}>Continue →</button></div>
          </div>
        </div>
      )}
      {run.phase === 'victory' && (
        <div className="screen">
          <div className="result-big"><GameIcon name="trophy" size={1.4} /> VICTORY</div>
          <p>You beat the house across all three acts.</p>
          <Stats run={run} />
          <div className="row"><button onClick={() => { localStorage.removeItem(SAVE_KEY); dispatch({ type: 'NEW_RUN' }); }}>New Run</button></div>
        </div>
      )}
      {run.phase === 'gameover' && (
        <div className="screen">
          <div className="result-big">GAME OVER</div>
          <p>The house always wins… eventually.</p>
          <Stats run={run} />
          <div className="row"><button onClick={() => { localStorage.removeItem(SAVE_KEY); dispatch({ type: 'NEW_RUN' }); }}>New Run</button></div>
        </div>
      )}
      {showDeck && <DeckModal upgradeModifier={run.shop?.serviceModifier} deck={run.deck} onClose={() => setShowDeck(false)} />}
      {run.picker && (
        <DeckModal upgradeModifier={run.shop?.serviceModifier} deck={run.deck} picker={run.picker} dispatch={dispatch}
          onClose={() => dispatch({ type: 'CANCEL_PICKER' })} />
      )}
      {run.packOpen !== null && <PackModal run={run} dispatch={dispatch} />}
    </div>
  );
}

function Stats({ run }: { run: RunState }) {
  return (
    <div className="panel">
      <div className="stat-line"><span>Rounds played</span><span>{run.stats.roundsPlayed}</span></div>
      <div className="stat-line"><span>Rounds won</span><span>{run.stats.roundsWon}</span></div>
      <div className="stat-line"><span>Cards played</span><span>{run.stats.cardsPlayed}</span></div>
      <div className="stat-line"><span>Best combo</span><span>{run.stats.bestCombo} cards</span></div>
      <div className="stat-line"><span>Money earned</span><span>£{run.stats.moneyEarned}</span></div>
    </div>
  );
}
