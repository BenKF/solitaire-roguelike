import { useState } from 'react';
import type { ActMap, MapNode } from '../game/map';
import { findNode, reachableNodes, bossById } from '../game/map';
import { targetFor } from '../game/rules';
import type { Action } from '../game/run';
import { Tip, useOutsideClose, canHover } from './Tip';

const NODE_ICON: Record<string, string> = { round: '♣', event: '?', miniboss: '☠', boss: '👑', rest: '🔥', treasure: '💰' };
const NODE_LABEL: Record<string, string> = { round: 'Round', event: 'Event', miniboss: 'Mini-boss', boss: 'Boss', rest: 'Rest', treasure: 'Treasure' };
const W = 520, ROW_H = 110, TOP = 60;

function nodePos(map: ActMap, n: MapNode): { x: number; y: number } {
  const count = map.floors[n.floor].length;
  const x = count === 1 ? W / 2 : (W * 0.12) + (W * 0.76) * (n.index / (count - 1));
  const y = TOP + n.floor * ROW_H;
  return { x, y };
}

export function MapView({ map, visited, dispatch }: { map: ActMap; visited: string[]; dispatch: (a: Action) => void }) {
  const reachable = new Set(reachableNodes(map, visited).map(n => n.id));
  const visitedSet = new Set(visited);
  const H = TOP * 2 + (map.floors.length - 1) * ROW_H;
  const [pop, setPop] = useState<{ id: string; pinned: boolean } | null>(null);
  useOutsideClose(pop !== null, '.map-node, .tip-pop', () => setPop(null));

  const popNode = pop ? findNode(map, pop.id) : null;

  function enter(n: MapNode) {
    dispatch({ type: 'SELECT_NODE', nodeId: n.id });
    if (n.type === 'miniboss' || n.type === 'boss') {
      // SELECT_NODE arms the preview; ENTER_NODE confirms it in one gesture
      dispatch({ type: 'ENTER_NODE' });
    }
    setPop(null);
  }

  return (
    <div className="map-wrap">
      <h3 style={{ textAlign: 'center', margin: '4px 0' }}>Act {map.act + 1} — {bossById(map.bossId).name} awaits</h3>
      <div className="map-legend">
        <span>♣ Round</span><span>? Event</span><span>☠ Mini-boss</span><span>🔥 Rest</span><span>💰 Treasure</span><span>👑 Boss</span>
      </div>
      <div style={{ position: 'relative', width: '100%', maxWidth: W, margin: '0 auto', height: H }}>
        <svg className="map-svg" width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0 }}>
          {map.floors.flat().flatMap(n =>
            n.edges.map(id => {
              const t = findNode(map, id)!;
              const a = nodePos(map, n), b = nodePos(map, t);
              const used = visitedSet.has(n.id) && visitedSet.has(t.id);
              return <line key={n.id + id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke={used ? '#ffe870' : '#d4af3755'} strokeWidth={used ? 4 : 2} />;
            }),
          )}
        </svg>
        {map.floors.flat().map(n => {
          const p = nodePos(map, n);
          const isReach = reachable.has(n.id);
          const cls = [
            'map-node',
            n.type === 'boss' ? 'boss-node' : '',
            visitedSet.has(n.id) ? 'visited' : isReach ? 'reachable' : 'locked',
          ].filter(Boolean).join(' ');
          return (
            <button
              key={n.id}
              className={cls}
              data-node-id={n.id}
              style={{ left: `${(p.x / W) * 100}%`, top: `${(p.y / H) * 100}%`, position: 'absolute' }}
              onMouseEnter={() => { if (canHover() && !pop?.pinned) setPop({ id: n.id, pinned: false }); }}
              onMouseLeave={() => { if (canHover() && pop && !pop.pinned && pop.id === n.id) setPop(null); }}
              onClick={() => setPop(cur => (cur?.id === n.id && cur.pinned ? null : { id: n.id, pinned: true }))}
            >
              {NODE_ICON[n.type]}
            </button>
          );
        })}
        {popNode && (() => {
          const p = nodePos(map, popNode);
          const boss = popNode.bossId ? bossById(popNode.bossId) : null;
          const isReach = reachable.has(popNode.id);
          const isVisited = visitedSet.has(popNode.id);
          const target = popNode.type === 'round' || popNode.type === 'miniboss' || popNode.type === 'boss'
            ? targetFor(popNode.globalIndex, popNode.type === 'round' ? 'round' : popNode.type === 'miniboss' ? 'miniboss' : 'boss', popNode.bossId)
            : null;
          const px = Math.min(75, Math.max(25, (p.x / W) * 100));
          return (
            <Tip
              open
              className={`map-pop ${popNode.floor === 0 ? 'below' : ''}`}
              x={`${px}%`}
              y={`${(p.y / H) * 100}%`}
            >
              <b>{boss ? boss.name : NODE_LABEL[popNode.type]}</b>
              <div style={{ fontSize: 13 }}>{NODE_LABEL[popNode.type]}{boss ? ` — ${boss.twist}` : ''}</div>
              {target !== null && <div style={{ fontSize: 13 }}>Target: {target}</div>}
              {isVisited && <div style={{ fontSize: 12, opacity: .7 }}>visited</div>}
              {isReach && (
                <button style={{ marginTop: 8, padding: '6px 14px', minHeight: 36, fontSize: 15 }}
                  onClick={e => { e.stopPropagation(); enter(popNode); }}>
                  Enter →
                </button>
              )}
            </Tip>
          );
        })()}
      </div>
    </div>
  );
}
