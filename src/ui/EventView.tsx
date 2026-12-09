import type { RunState, Action } from '../game/run';
import { eventDefFor } from '../game/events';
import { RELIC_BY_ID } from '../game/relics';

export function EventView({ run, dispatch }: { run: RunState; dispatch: (a: Action) => void }) {
  const ev = run.event!;
  const def = eventDefFor(ev.eventId, {
    money: run.money, relics: run.relics, transmute: ev.transmute, recolor: ev.recolor,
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
        {!ev.message && (
          <div className="row">
            <button className="secondary" onClick={() => dispatch({ type: 'LEAVE_EVENT' })}>Leave</button>
          </div>
        )}
      </div>
    </div>
  );
}
