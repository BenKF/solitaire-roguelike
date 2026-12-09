import { useEffect, useState } from 'react';
import type { RoundState } from '../game/round';
import { comboBreakdown, isValidMove, columnVisibleCount } from '../game/round';
import { CardView } from './CardView';
import type { Action } from '../game/run';

const OVERLAP = 'var(--overlap)';

export function RoundView({ round, dispatch }: { round: RoundState; dispatch: (a: Action) => void }) {
  const rules = round.rules;
  const bd = comboBreakdown(round);
  const [pop, setPop] = useState(0);
  useEffect(() => { setPop(p => p + 1); }, [round.roundScore]);
  const noMoves = round.columns.every((_, i) => !isValidMove(round, i));

  return (
    <div className="round-area">
      <div className="scorebar">
        <span>
          Points {bd.points} × Mult {bd.mult} ={' '}
          <b className="score-pop" key={pop}>{bd.score}</b>
        </span>
        <span>Round <b>{round.roundScore}</b> / {rules.targetScore}</span>
      </div>

      <div className="columns">
        {round.columns.map((col, i) => {
          const visCount = columnVisibleCount(round, i);
          const top = col[col.length - 1];
          const canPlay = isValidMove(round, i);
          const disabledTop = top ? rules.isDisabled(top, i) : false;
          const height = `calc(var(--card-h) + ${Math.max(0, col.length - 1)} * ${OVERLAP})`;
          return (
            <div className="column" key={i} style={{ height }}
              onClick={canPlay ? () => dispatch({ type: 'PLAY_COLUMN', column: i }) : undefined}>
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
                    playable={isTop && canPlay && rules.highlightValid}
                    style={{ top: `calc(${j} * ${OVERLAP})`, zIndex: j, position: 'absolute' }}
                    onClick={isTop && canPlay ? () => dispatch({ type: 'PLAY_COLUMN', column: i }) : undefined}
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
              ? <CardView faceDown />
              : <div className="card" style={{ opacity: .3, background: 'transparent', border: '2px dashed #fff4' }} />}
            <span className="count">{round.stock.length}</span>
          </div>
          <button onClick={() => dispatch({ type: 'DRAW' })} disabled={round.stock.length === 0}>
            Draw{rules.drawCount > 1 ? ` ×${rules.drawCount}` : ''}{noMoves && round.stock.length ? '!' : ''}
          </button>
          {round.discard.length > 0 && (
            <div title="Burned cards">
              <CardView card={round.discard[round.discard.length - 1]} size="small" />
              <div style={{ fontSize: 12, textAlign: 'center' }}>burned ×{round.discard.length}</div>
            </div>
          )}
        </div>
        <div className="combo-row">
          {round.combo.map((card, i) => (
            <CardView key={card.id} card={card} size="combo" active={i === round.combo.length - 1} />
          ))}
          {round.combo.length === 0 && <span style={{ opacity: .5, padding: 8 }}>combo</span>}
        </div>
      </div>
    </div>
  );
}
