import type { RunState, Action } from '../game/run';
import { rerollCost, removeCost } from '../game/shop';
import { CardView } from './CardView';

export function ShopView({ run, dispatch, onShowRemove }: { run: RunState; dispatch: (a: Action) => void; onShowRemove: () => void }) {
  const shop = run.shop!;
  const rCost = rerollCost(shop);
  const rmCost = removeCost(run.removeUses);
  return (
    <div className="screen">
      <h2 style={{ color: 'var(--gold)', marginBottom: 4 }}>The Shop</h2>
      <div className="money"><span className="chip-icon" />£{run.money}</div>
      <h3>Relics</h3>
      <div className="shop-grid">
        {shop.relics.map((s, i) => (
          <div className={`shop-item ${s.sold ? 'sold' : ''}`} key={i}>
            <div className="relic-icon">{s.relic!.icon}</div>
            <b>{s.relic!.name}</b>
            <div className="desc">{s.relic!.description}</div>
            {s.sold
              ? <span>SOLD</span>
              : <button disabled={run.money < s.price} onClick={() => dispatch({ type: 'BUY_RELIC', index: i })}>
                  <span className="price">£{s.price}</span>
                </button>}
          </div>
        ))}
        {shop.relics.length === 0 && <p>Nothing left to sell…</p>}
      </div>
      <h3>Cards</h3>
      <div className="shop-grid">
        {shop.cards.map((s, i) => (
          <div className={`shop-item ${s.sold ? 'sold' : ''}`} key={i}>
            <CardView card={s.card} size="small" />
            {s.sold
              ? <span>SOLD</span>
              : <button disabled={run.money < s.price} onClick={() => dispatch({ type: 'BUY_CARD', index: i })}>
                  <span className="price">£{s.price}</span>
                </button>}
          </div>
        ))}
      </div>
      <div className="row">
        <button className="secondary" disabled={run.money < rmCost || run.deck.length <= 1} onClick={onShowRemove}>
          Remove a card (£{rmCost})
        </button>
        <button className="secondary" disabled={run.money < rCost} onClick={() => dispatch({ type: 'REROLL' })}>
          Reroll (£{rCost})
        </button>
      </div>
      <div className="row">
        <button onClick={() => dispatch({ type: 'LEAVE_SHOP' })}>Continue to map →</button>
      </div>
    </div>
  );
}
