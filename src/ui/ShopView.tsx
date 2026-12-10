import type { RunState, Action } from '../game/run';
import { rerollCost, removeCost, priceFor, CONSUMABLES } from '../game/shop';
import { BALANCE } from '../game/balance';
import { MODIFIER_INFO } from '../game/types';
import { CardView } from './CardView';

const SERVICE_INFO: Record<string, { name: string; desc: string }> = {
  remove: { name: 'Remove', desc: 'Remove a card from your deck' },
  upgrade: { name: 'Upgrade', desc: 'Give a card this shop\'s modifier' },
  copy: { name: 'Copy', desc: 'Duplicate a card in your deck' },
  alter: { name: 'Alter', desc: 'Change a card\'s suit or rank ±1' },
};

export function ShopView({ run, dispatch }: { run: RunState; dispatch: (a: Action) => void }) {
  const shop = run.shop!;
  const rCost = priceFor(run, shop, 'reroll', rerollCost(shop));
  const cInfo = CONSUMABLES.find(c => c.id === shop.consumable.consumable)!;
  return (
    <div className="screen">
      <h2 style={{ color: 'var(--gold)', marginBottom: 4 }}>The Shop</h2>
      <div className="money"><span className="chip-icon" />£{run.money}</div>
      <h3>Relics</h3>
      <div className="shop-grid">
        {shop.relics.map((s, i) => {
          const cost = priceFor(run, shop, `relics:${i}`, s.price);
          const sale = shop.saleKey === `relics:${i}`;
          return (
            <div className={`shop-item ${s.sold ? 'sold' : ''}`} key={i}>
              {sale && <span className="sale-tag">SALE</span>}
              <div className="relic-icon">{s.relic.icon}</div>
              <b>{s.relic.name}</b>
              <div className="desc">{s.relic.description}</div>
              {s.sold
                ? <span>SOLD</span>
                : <button disabled={run.money < cost} onClick={() => dispatch({ type: 'BUY_RELIC', index: i })}>
                    {sale && <s>£{s.price}</s>} £{cost}
                  </button>}
            </div>
          );
        })}
        {shop.relics.length === 0 && <p>Nothing left to sell…</p>}
      </div>
      <h3>Packs</h3>
      <div className="shop-grid">
        {shop.packs.map((p, i) => {
          const cost = priceFor(run, shop, `packs:${i}`, p.price);
          const sale = shop.saleKey === `packs:${i}`;
          return (
            <div className={`shop-item ${p.sold ? 'sold' : ''}`} key={i}>
              {sale && <span className="sale-tag">SALE</span>}
              <div className="relic-icon">🎴</div>
              <b>{p.pack === 'small' ? 'Small Pack' : 'Big Pack'}</b>
              <div className="desc">{p.pack === 'small'
                ? `${BALANCE.smallPackSize} cards, keep ${BALANCE.smallPackPicks}`
                : `${BALANCE.bigPackSize} cards, keep ${BALANCE.bigPackPicks}`}</div>
              {p.sold
                ? <span>SOLD</span>
                : <button disabled={run.money < cost} onClick={() => dispatch({ type: 'BUY_PACK', index: i })}>
                    {sale && <s>£{p.price}</s>} £{cost}
                  </button>}
            </div>
          );
        })}
        <div className={`shop-item ${shop.consumable.sold ? 'sold' : ''}`}>
          {shop.saleKey === 'consumable:0' && <span className="sale-tag">SALE</span>}
          <div className="relic-icon">{cInfo.icon}</div>
          <b>{cInfo.name}</b>
          <div className="desc">{cInfo.desc}</div>
          {shop.consumable.sold
            ? <span>SOLD</span>
            : <button
                disabled={run.money < priceFor(run, shop, 'consumable:0', shop.consumable.price)
                  || run.consumables.length >= BALANCE.consumableSlots}
                onClick={() => dispatch({ type: 'BUY_CONSUMABLE' })}>
                {run.consumables.length >= BALANCE.consumableSlots
                  ? 'Slots full'
                  : `${shop.saleKey === 'consumable:0' ? '' : ''}£${priceFor(run, shop, 'consumable:0', shop.consumable.price)}`}
              </button>}
        </div>
      </div>
      <h3>Services</h3>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {shop.services.map((s, i) => {
          const base = s.service === 'remove' ? removeCost(run.removeUses) : s.price;
          const cost = priceFor(run, shop, `services:${i}`, base);
          const sale = shop.saleKey === `services:${i}`;
          const info = SERVICE_INFO[s.service];
          return (
            <button key={s.service} className="secondary" style={{ position: 'relative' }}
              disabled={s.sold || run.money < cost || (s.service !== 'copy' && run.deck.length <= 1)}
              title={s.service === 'upgrade' ? `${info.desc}: ${MODIFIER_INFO[shop.serviceModifier].badge}` : info.desc}
              onClick={() => dispatch({ type: 'OPEN_SERVICE', service: s.service })}>
              {sale && <span className="sale-tag">SALE</span>}
              {info.name}{s.service === 'upgrade' ? ` → ${MODIFIER_INFO[shop.serviceModifier].badge}` : ''}
              {' '}({sale ? <><s>£{base}</s> £{cost}</> : `£${cost}`}){s.sold ? ' — used' : ''}
            </button>
          );
        })}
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

/** Pack-opening modal: pick 1 (small) or 2 (big), or skip (no refund). */
export function PackModal({ run, dispatch }: { run: RunState; dispatch: (a: Action) => void }) {
  const pack = run.shop?.packs[run.packOpen ?? -1];
  if (!pack) return null;
  const need = pack.pack === 'small' ? BALANCE.smallPackPicks : BALANCE.bigPackPicks;
  return (
    <div className="modal-back">
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>{pack.pack === 'small' ? 'Small Pack' : 'Big Pack'} — pick {need}</h3>
        <div className="pack-cards">
          {pack.cards.map(c => (
            <CardView key={c.id} card={c} modTip
              playable
              onClick={() => dispatch({ type: 'PACK_PICK', cardId: c.id })} />
          ))}
          {pack.cards.length === 0 && <p>None left.</p>}
        </div>
        <div className="row">
          <button className="secondary" onClick={() => dispatch({ type: 'PACK_SKIP' })}>Skip</button>
        </div>
      </div>
    </div>
  );
}
