import type { ActMap, MapNode } from '../game/map';
import { findNode, reachableNodes, bossById } from '../game/map';
import type { Action } from '../game/run';

const NODE_ICON: Record<string, string> = { round: '♣', event: '?', miniboss: '☠', boss: '👑' };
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
  return (
    <div className="map-wrap">
      <h3 style={{ textAlign: 'center', margin: '4px 0' }}>Act {map.act + 1} — {bossById(map.bossId).name} awaits</h3>
      <div className="map-legend">
        <span>♣ Round</span><span>? Event</span><span>☠ Mini-boss</span><span>👑 Boss</span>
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
          const boss = n.bossId ? bossById(n.bossId) : null;
          return (
            <button
              key={n.id}
              className={cls}
              style={{ left: `${(p.x / W) * 100}%`, top: `${(p.y / H) * 100}%`, position: 'absolute' }}
              disabled={!isReach}
              title={boss ? `${boss.name}: ${boss.twist}` : n.type}
              onClick={() => dispatch({ type: 'SELECT_NODE', nodeId: n.id })}
            >
              {NODE_ICON[n.type]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
