import type { RunState } from '../game/run';
import { RELIC_BY_ID } from '../game/relics';
import { BALANCE } from '../game/balance';
import { Tip, useOutsideClose, useTipState, canHover } from './Tip';

export function RelicBar({ run }: { run: RunState }) {
  const tip = useTipState();
  useOutsideClose(tip.openId !== null, '.relic', tip.close);
  return (
    <div className="relic-bar">
      {run.relics.map(id => {
        const r = RELIC_BY_ID[id];
        if (!r) return null;
        const st = r.status?.({
          run: { relics: run.relics, relicState: run.relicState },
          round: run.round ? {
            relicState: run.round.relicState,
            combo: run.round.combo,
            bankedCombos: run.round.bankedCombos,
          } : null,
        });
        return (
          <div
            key={id}
            className={`relic ${r.rarity === 'bad' ? 'bad' : ''} ${st?.spent ? 'spent' : ''}`}
            onClick={() => tip.toggle(id)}
            onMouseEnter={() => { if (canHover()) tip.open(id); }}
            onMouseLeave={() => { if (canHover()) tip.closeIfUnpinned(id); }}
          >
            {r.icon}
            {st?.counter && <span className="counter">{st.counter}</span>}
            <Tip open={tip.openId === id} x="50%" y="110%" className="relic-tip">
              <b>{r.name}</b><br />{r.description}
            </Tip>
          </div>
        );
      })}
    </div>
  );
}

export function Hud({ run, onShowDeck }: { run: RunState; onShowDeck: () => void }) {
  return (
    <div className="hud">
      <span className="hearts">{'♥'.repeat(Math.max(0, run.lives))}</span>
      <span className="money"><span className="chip-icon" />£{run.money}</span>
      <span>Act {run.act + 1}/{BALANCE.acts} · Floor {Math.min(run.visited.length + 1, BALANCE.floorsPerAct + 1)}</span>
      <RelicBar run={run} />
      <span className="spacer" />
      <button className="secondary deck-btn" onClick={onShowDeck} title="Your deck">🂠 {run.deck.length}</button>
    </div>
  );
}
