import { useState } from 'react';
import type { RunState } from '../game/run';
import { RELIC_BY_ID } from '../game/relics';
import { BALANCE } from '../game/balance';

export function RelicBar({ relics }: { relics: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="relic-bar">
      {relics.map(id => {
        const r = RELIC_BY_ID[id];
        if (!r) return null;
        return (
          <div
            key={id}
            className={`relic ${r.rarity === 'bad' ? 'bad' : ''} ${open === id ? 'open' : ''}`}
            onClick={() => setOpen(open === id ? null : id)}
          >
            {r.icon}
            <div className="tip"><b>{r.name}</b><br />{r.description}</div>
          </div>
        );
      })}
    </div>
  );
}

export function Hud({ run, onShowDeck }: { run: RunState; onShowDeck: () => void }) {
  return (
    <div className="hud">
      <span className="hearts">{'♥'.repeat(Math.max(0, run.lives))}{'♡'.repeat(Math.max(0, 0))}</span>
      <span className="money"><span className="chip-icon" />£{run.money}</span>
      <span>Act {run.act + 1}/{BALANCE.acts} · Floor {Math.min(run.visited.length + 1, BALANCE.floorsPerAct + 1)}</span>
      <RelicBar relics={run.relics} />
      <span className="spacer" />
      <button className="secondary" onClick={onShowDeck}>Deck ({run.deck.length})</button>
    </div>
  );
}
