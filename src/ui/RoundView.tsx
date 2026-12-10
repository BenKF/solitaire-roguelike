import { useEffect, useRef, useState } from 'react';
import type { RoundState } from '../game/round';
import { comboBreakdown, isValidMove, columnVisibleCount, canUseConsumable } from '../game/round';
import { CONSUMABLES, type ConsumableId } from '../game/shop';
import { CardView } from './CardView';
import { GameIcon } from './GameIcon';
import type { Action } from '../game/run';

const OVERLAP = 'var(--overlap)';

export function RoundView({ round, consumables = [], dispatch }: {
  round: RoundState;
  consumables?: ConsumableId[];
  dispatch: (a: Action) => void;
}) {
  const rules = round.rules;
  const bd = comboBreakdown(round);
  const [pop, setPop] = useState(0);
  const [pending, setPending] = useState<number | null>(null); // consumable index
  const [awaitCol, setAwaitCol] = useState(false);            // reverse: pick a column
  useEffect(() => { setPop(p => p + 1); }, [round.roundScore]);
  const comboRef = useRef<HTMLDivElement>(null);
  // keep the newest combo card in view when the row overflows
  useEffect(() => {
    const el = comboRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [round.combo.length]);
  const noMoves = round.columns.every((_, i) => !isValidMove(round, i));
  const pendingId = pending !== null ? consumables[pending] : null;
  const pendingInfo = pendingId ? CONSUMABLES.find(c => c.id === pendingId) : null;

  const useConsumable = (extra?: Partial<Action>) => {
    if (pending === null) return;
    dispatch({ type: 'USE_CONSUMABLE', index: pending, ...extra } as Action);
    setPending(null);
    setAwaitCol(false);
  };

  return (
    <div className="round-area">
      {round.flash && <div className="flash-toast" key={round.actionSeq}>{round.flash}</div>}
      <div className="scorebar">
        <span>
          Points {bd.points} × Mult {bd.mult} ={' '}
          <b className="score-pop" key={pop}>{bd.score}</b>
          {bd.tags.length > 0 && <span className="score-tags">{bd.tags.join(' · ')}</span>}
        </span>
        <span>
          Round <b>{round.roundScore}</b>{rules.practice ? '' : ` / ${rules.targetScore}`}
          {rules.phaseTwists && (
            <span className="phase-label">Phase {round.phaseIndex + 1}/{rules.phaseTwists.length}: {rules.phaseTwists[round.phaseIndex]}</span>
          )}
        </span>
      </div>

      <div className="columns">
        {round.columns.map((col, i) => {
          const visCount = columnVisibleCount(round, i);
          const top = col[col.length - 1];
          const canPlay = isValidMove(round, i);
          const disabledTop = top ? rules.isDisabled(top, i) : false;
          const height = `calc(var(--card-h) + ${Math.max(0, col.length - 1)} * ${OVERLAP})`;
          const onColClick = awaitCol && col.length >= 2
            ? () => useConsumable({ column: i })
            : canPlay ? () => dispatch({ type: 'PLAY_COLUMN', column: i }) : undefined;
          return (
            <div className={`column${awaitCol && col.length >= 2 ? ' pick-col' : ''}`} key={i} style={{ height }}
              onClick={onColClick}>
              <div className="slot" />
              {col.map((card, j) => {
                const isTop = j === col.length - 1;
                const faceDown = col.length - 1 - j >= visCount;
                const disabled = isTop && disabledTop;
                return (
                  <CardView
                    key={card.id}
                    card={faceDown ? undefined : card}
                    faceDown={faceDown}
                    disabled={disabled}
                    playable={isTop && (canPlay || awaitCol)}
                    style={{ top: `calc(${j} * ${OVERLAP})`, zIndex: j, position: 'absolute' }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="bottom-row">
        <div className="stock-area">
          <div className="pile" onClick={() => dispatch({ type: 'DRAW' })} style={{ cursor: round.stock.length ? 'pointer' : 'default' }}>
            {round.stock.length > 0
              ? rules.peek
                ? <CardView card={round.stock[0]} size="normal" />
                : <CardView faceDown />
              : <div className="card" style={{ opacity: .3, background: 'transparent', border: '2px dashed #fff4' }} />}
            <span className="count">{round.stock.length}</span>
          </div>
          <button onClick={() => dispatch({ type: 'DRAW' })} disabled={round.stock.length === 0}>
            Draw{rules.drawCount > 1 ? ` ×${rules.drawCount}` : ''}{noMoves && round.stock.length ? '!' : ''}
          </button>
          {consumables.length > 0 && (
            <div className="tray">
              {consumables.map((id, i) => {
                const info = CONSUMABLES.find(c => c.id === id)!;
                return (
                  <button key={`${id}-${i}`} className="tray-btn" title={info.name}
                    onPointerDown={e => e.currentTarget.classList.add('icon-wiggle')}
                    onAnimationEnd={e => e.currentTarget.classList.remove('icon-wiggle')}
                    onClick={() => { setPending(i); setAwaitCol(false); }}>
                    <GameIcon name={info.icon} />
                  </button>
                );
              })}
              {pending !== null && pendingInfo && (() => {
                const chk = pendingId ? canUseConsumable(round, pendingId) : { ok: false };
                return (
                <div className="tray-pop">
                  <b>{pendingInfo.name}</b>
                  <div style={{ fontSize: 12, margin: '4px 0' }}>{pendingInfo.desc}</div>
                  {!chk.ok && <div style={{ fontSize: 12, color: '#ff9d7a', marginBottom: 4 }}>{chk.reason}</div>}
                  {pendingId === 'step' ? (
                    <div className="row" style={{ justifyContent: 'center' }}>
                      <button disabled={!chk.ok} onClick={() => useConsumable({ dir: -1 })}>▼ −1</button>
                      <button disabled={!chk.ok} onClick={() => useConsumable({ dir: 1 })}>▲ +1</button>
                    </div>
                  ) : pendingId === 'reverse' ? (
                    awaitCol
                      ? <div style={{ fontSize: 12 }}>Tap a column…</div>
                      : <button disabled={!chk.ok} onClick={() => setAwaitCol(true)}>Use</button>
                  ) : (
                    <button disabled={!chk.ok} title={chk.reason} onClick={() => useConsumable()}>Use</button>
                  )}
                  <button className="secondary" style={{ marginTop: 4 }}
                    onClick={() => { setPending(null); setAwaitCol(false); }}>Cancel</button>
                </div>
                );
              })()}
            </div>
          )}
          {round.discard.length > 0 && (
            <div title="Burned cards">
              <CardView card={round.discard[round.discard.length - 1]} size="small" />
              <div style={{ fontSize: 12, textAlign: 'center' }}>burned ×{round.discard.length}</div>
            </div>
          )}
        </div>
        <div className="combo-row" ref={comboRef}>
          {round.combo.map((card, i) => (
            <CardView key={card.id} card={card} size="combo" active={i === round.combo.length - 1} />
          ))}
          {round.combo.length === 0 && <span style={{ opacity: .5, padding: 8 }}>combo</span>}
        </div>
      </div>
    </div>
  );
}
