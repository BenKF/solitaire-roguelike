import type { RunState, Action } from '../game/run';
import { eventDefFor } from '../game/events';
import { RELIC_BY_ID } from '../game/relics';
import { useState } from 'react';
import type { Card } from '../game/types';
import { CardView } from './CardView';
import { CardInfoPopup } from './CardInfoPopup';

export function EventView({ run, dispatch }: { run: RunState; dispatch: (a: Action) => void }) {
  const [info, setInfo] = useState<Card | null>(null);
  const ev = run.event!;
  const def = eventDefFor(ev.eventId, {
    money: run.money, relics: run.relics, deckSize: run.deck.length,
    transmute: ev.transmute, recolor: ev.recolor, altarRank: ev.altarRank,
    deck: run.deck,
  });
  return (
    <div className="screen">
      <div className="panel">
        <h2 style={{ color: 'var(--gold)', marginTop: 0 }}>{def.title}</h2>
        <p><i>{def.flavor}</i></p>
        {ev.message ? (
          <>
            <p style={{ color: '#ffe870' }}>{ev.message}</p>
            <div className="row">
              <button onClick={() => dispatch({ type: 'LEAVE_EVENT' })}>Continue</button>
            </div>
          </>
        ) : ev.packCards ? (
          <>
            <p>Take one card for free:</p>
            <div className="pack-cards">
              {ev.packCards.map(cd => (
                <CardView key={cd.id} card={cd} modTip playable onClick={() => setInfo(cd)} />
              ))}
            </div>
          </>
        ) : ev.doors ? (
          <>
            <p>Pick a door:</p>
            <div className="row" style={{ justifyContent: 'center', gap: 16 }}>
              {ev.doors.map((_, i) => (
                <button key={i} className="door" onClick={() => dispatch({ type: 'EVENT_PICK_DOOR', index: i })}>
                  <span className="card back" style={{ width: 56, height: 78, display: 'inline-block' }} />
                </button>
              ))}
            </div>
          </>
        ) : ev.eventId === 'relic-swap' ? (
          <>
            <p>Choose one of your relics to swap:</p>
            <div className="relic-bar" style={{ justifyContent: 'center' }}>
              {run.relics.map(id => {
                const r = RELIC_BY_ID[id];
                return (
                  <button key={id} className="secondary" style={{ fontSize: 14 }}
                    onClick={() => dispatch({ type: 'EVENT_CHOICE', choiceId: 'swap', swapRelicId: id })}>
                    {r?.icon} {r?.name}
                  </button>
                );
              })}
              {run.relics.length === 0 && <p>You have no relics.</p>}
            </div>
          </>
        ) : (
          <div className="row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            {def.choices.map(ch => (
              <button key={ch.id} disabled={ch.disabled}
                title={ch.disabledReason}
                onClick={() => dispatch({ type: 'EVENT_CHOICE', choiceId: ch.id })}>
                {ch.label}{ch.disabled && ch.disabledReason ? ` (${ch.disabledReason})` : ''}
              </button>
            ))}
          </div>
        )}
        {!ev.message && !ev.packCards && !ev.doors && (
          <div className="row">
            <button className="secondary" onClick={() => dispatch({ type: 'LEAVE_EVENT' })}>Leave</button>
          </div>
        )}
      </div>
      {info && (
        <CardInfoPopup card={info} verb="Take"
          onSelect={() => { dispatch({ type: 'EVENT_PICK_CARD', cardId: info.id }); setInfo(null); }}
          onClose={() => setInfo(null)} />
      )}
    </div>
  );
}
