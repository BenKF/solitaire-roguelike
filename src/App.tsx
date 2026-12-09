import { useEffect, useReducer, useState } from 'react';
import { reducer, cloneRun, newRun, type RunState, type Action } from './game/run';
import { findNode, bossById } from './game/map';
import { computeRoundRules } from './game/rules';
import { Hud } from './ui/Hud';
import { MapView } from './ui/MapView';
import { RoundView } from './ui/RoundView';
import { ShopView } from './ui/ShopView';
import { EventView } from './ui/EventView';
import { DeckModal } from './ui/DeckModal';
import { BALANCE } from './game/balance';
import { RELIC_BY_ID } from './game/relics';

const SAVE_KEY = 'solitaire-roguelike-save-v1';

function loadSave(): RunState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const run = JSON.parse(raw) as RunState;
    if (!run || typeof run.seed !== 'number' || !run.map) return null;
    // round rules contain functions; recompute them after a reload
    if (run.phase === 'round' && run.round && run.resultNodeId) {
      const node = findNode(run.map, run.resultNodeId);
      if (!node) return null;
      run.round.rules = computeRoundRules(
        { relics: run.relics, seed: run.seed + node.globalIndex * 977 }, node);
    }
    return run;
  } catch {
    return null;
  }
}

type Screen = 'title' | 'game';

export default function App() {
  const [saved] = useState<RunState | null>(loadSave);
  const [run, dispatch] = useReducer((s: RunState, a: Action) => reducer(cloneRun(s), a), saved ?? newRun());
  const [screen, setScreen] = useState<Screen>('title');
  const [showDeck, setShowDeck] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);

  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__run = run;
      (window as unknown as Record<string, unknown>).__dispatch = dispatch;
    }
  });

  useEffect(() => {
    if (run && screen === 'game') {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(run)); } catch { /* ignore */ }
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
            {saved && <button onClick={() => setScreen('game')}>Continue Run</button>}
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
          </div>
          <div className="panel how-to" style={{ marginTop: 24 }}>
            <h3 style={{ marginTop: 0, color: 'var(--gold)' }}>How to play</h3>
            <ul>
              <li>Cards are dealt into columns. The top card of the stock starts your combo.</li>
              <li>Play a column's <b>top card</b> if its rank is one above or below the active card (K wraps to A).</li>
              <li>Combo score = <b>Points × Mult</b> — longer combos multiply harder.</li>
              <li>Tap the stock to draw (banks your combo) when stuck.</li>
              <li>Beat the target score or lose a life. Spend winnings on relics and cards.</li>
              <li>Choose your path through 3 acts to the final boss.</li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  const previewNode = run.previewNodeId ? findNode(run.map, run.previewNodeId) : null;
  const previewBoss = previewNode?.bossId ? bossById(previewNode.bossId) : null;

  return (
    <div className="app">
      <Hud run={run} onShowDeck={() => setShowDeck(true)} />
      {run.phase === 'map' && <MapView map={run.map} visited={run.visited} dispatch={dispatch} />}
      {run.phase === 'round' && run.round && <RoundView round={run.round} dispatch={dispatch} />}
      {run.phase === 'event' && run.event && <EventView run={run} dispatch={dispatch} />}
      {run.phase === 'relicReward' && (
        <div className="screen">
          <div className="panel" style={{ textAlign: 'center' }}>
            <h2 style={{ color: 'var(--gold)', marginTop: 0 }}>Mini-boss defeated!</h2>
            <p>Choose one relic as your spoils:</p>
            <div className="shop-grid">
              {run.relicOffers.map(id => {
                const r = RELIC_BY_ID[id];
                return (
                  <div className="shop-item" key={id}>
                    <div className="relic-icon">{r.icon}</div>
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
      {run.phase === 'shop' && run.shop && (
        <ShopView run={run} dispatch={dispatch} onShowRemove={() => dispatch({ type: 'OPEN_REMOVE' })} />
      )}
      {run.phase === 'result' && run.result && (
        <div className="screen">
          <div className="panel">
            <div className="result-big">{run.result.success ? '★ Round Cleared ★' : 'Busted'}</div>
            <div className="stat-line"><span>Score</span><span>{run.result.score} / {run.result.target}</span></div>
            <div className="stat-line"><span>Stock left</span><span>{run.result.stockLeft} (+£{run.result.stockLeft * BALANCE.rewardPerStockCard})</span></div>
            {run.result.success && (
              <div className="stat-line">
                <span>{run.result.miniboss ? 'Mini-boss bonus' : run.result.winBonus === BALANCE.bossWinBonus ? 'Boss bonus' : 'Win bonus'}</span>
                <span>+£{run.result.winBonus}</span>
              </div>
            )}
            {!run.result.success && <div className="stat-line"><span>Life lost</span><span>−1 ♥</span></div>}
            <div className="stat-line"><span>Total earned</span><span>£{run.result.reward}</span></div>
            <div className="row"><button onClick={() => dispatch({ type: 'CONTINUE_RESULT' })}>To the shop →</button></div>
          </div>
        </div>
      )}
      {run.phase === 'victory' && (
        <div className="screen">
          <div className="result-big">🏆 VICTORY</div>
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
      {run.phase === 'nodePreview' && previewNode && (
        <div className="modal-back">
          <div className="modal" style={{ textAlign: 'center' }}>
            <h2 style={{ color: previewNode.type === 'boss' ? '#e0473f' : 'var(--gold)' }}>
              {previewNode.type === 'boss' ? '👑 BOSS' : '☠ MINI-BOSS'}: {previewBoss?.name}
            </h2>
            <p><i>{previewBoss?.twist}</i></p>
            <div className="row">
              <button onClick={() => dispatch({ type: 'ENTER_NODE' })}>Enter</button>
              <button className="secondary" onClick={() => dispatch({ type: 'CANCEL_PREVIEW' })}>Back</button>
            </div>
          </div>
        </div>
      )}
      {showDeck && <DeckModal deck={run.deck} onClose={() => setShowDeck(false)} />}
      {run.removingCard && (
        <DeckModal
          deck={run.deck}
          title="Remove a card"
          removable
          onRemove={id => dispatch({ type: 'REMOVE_CARD', cardId: id })}
          onClose={() => dispatch({ type: 'CANCEL_REMOVE' })}
        />
      )}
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
