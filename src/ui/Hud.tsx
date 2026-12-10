import { useEffect, useRef, useState } from 'react';
import type { RunState } from '../game/run';
import { RELIC_BY_ID } from '../game/relics';
import { BALANCE } from '../game/balance';
import { GameIcon } from './GameIcon';
import { Tip, useOutsideClose, useTipState, canHover } from './Tip';

export function RelicBar({ run }: { run: RunState }) {
  const tip = useTipState();
  useOutsideClose(tip.openId !== null, '.relic, .tip-pop', tip.close);
  const relicRefs = useRef<Record<string, HTMLDivElement>>({});
  const triggers = run.round?.triggers ?? [];
  const seq = run.round?.actionSeq ?? 0;
  const [wiggling, setWiggling] = useState<string | null>(null);
  const countersRef = useRef<Record<string, string>>({});
  const [pulsing, setPulsing] = useState<Record<string, number>>({});

  // counter-pulse: re-render whenever statuses change; detect counter diffs
  const statuses = run.relics.map(id => ({
    id,
    st: RELIC_BY_ID[id]?.status?.({
      run: { relics: run.relics, relicState: run.relicState },
      round: run.round ? {
        relicState: run.round.relicState,
        combo: run.round.combo,
        bankedCombos: run.round.bankedCombos,
      } : null,
    }),
  }));
  useEffect(() => {
    for (const { id, st } of statuses) {
      const c = st?.counter ?? '';
      if (countersRef.current[id] !== undefined && countersRef.current[id] !== c) {
        setPulsing(p => ({ ...p, [id]: (p[id] ?? 0) + 1 }));
      }
      countersRef.current[id] = c;
    }
  });

  return (
    <div className="relic-bar">
      {statuses.map(({ id, st }) => {
        const r = RELIC_BY_ID[id];
        if (!r) return null;
        const fired = triggers.includes(id);
        const anim = fired ? (r.rarity === 'bad' ? 'icon-shake' : 'icon-bounce') : '';
        return (
          <div
            key={id}
            className={`relic ${r.rarity === 'bad' ? 'bad' : ''} ${st?.spent ? 'spent' : ''} ${wiggling === id ? 'icon-wiggle' : ''}`}
            ref={el => { if (el) relicRefs.current[id] = el; }}
            onClick={() => tip.toggle(id)}
            onPointerDown={() => setWiggling(id)}
            onAnimationEnd={() => setWiggling(w => (w === id ? null : w))}
            onMouseEnter={() => { if (canHover()) tip.open(id); }}
            onMouseLeave={() => { if (canHover()) tip.closeIfUnpinned(id); }}
          >
            <GameIcon key={fired ? `icon-${seq}` : 'icon-0'} name={r.icon} className={anim} />
            {st?.counter && (
              <span className="counter" key={`ctr-${pulsing[id] ?? 0}`}>
                <span className={pulsing[id] ? 'counter-pulse' : ''} key={`ctr-p${pulsing[id] ?? 0}`}>{st.counter}</span>
              </span>
            )}
            <Tip open={tip.openId === id} anchor={relicRefs.current[id] ?? null} className="relic-tip">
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
      <span className="hearts">
        <span className="hud-full">
          {Array.from({ length: Math.max(0, run.lives) }, (_, i) => (
            <GameIcon key={i} name="red-heart" />
          ))}
        </span>
        <span className="hud-compact"><GameIcon name="red-heart" /> ×{Math.max(0, run.lives)}</span>
      </span>
      <span className="money"><span className="chip-icon" />£{run.money}</span>
      <span className="hud-full">Act {run.act + 1}/{BALANCE.acts} · Floor {Math.min(run.visited.length + 1, BALANCE.floorsPerAct + 1)}</span>
      <span className="hud-compact">A{run.act + 1} · F{Math.min(run.visited.length + 1, BALANCE.floorsPerAct + 1)}</span>
      <RelicBar run={run} />
      <span className="spacer" />
      <button className="secondary deck-btn" onClick={onShowDeck} title="Your deck">
        <span className="mini-back" aria-hidden="true" /> {run.deck.length}
      </button>
    </div>
  );
}
