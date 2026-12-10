import { useState } from 'react';
import type { Card } from '../game/types';
import type { RunState, Action } from '../game/run';
import { rerollCost, removeCost, priceFor, CONSUMABLES } from '../game/shop';
import { BALANCE } from '../game/balance';
import { MODIFIER_INFO } from '../game/types';
import { CardView } from './CardView';
import { GameIcon } from './GameIcon';
import { CardInfoPopup } from './CardInfoPopup';
import { Modal } from './Modal';

const SERVICE_INFO: Record<string, { name: string; desc: string }> = {
  remove: { name: 'Remove', desc: 'Remove a card from your deck' },
  upgrade: { name: 'Upgrade', desc: 'Give a card this shop\'s modifier' },
  copy: { name: 'Copy', desc: 'Duplicate a card in your deck' },
  alter: { name: 'Alter', desc: 'Change a card\'s suit or rank ±1' },
};

const wiggle = (e: React.PointerEvent<HTMLDivElement>) => {
  const el = e.currentTarget;
  if (el.classList.contains('sold') || el.querySelector('button:disabled,[aria-disabled="true"]')) return;
  el.classList.add('icon-wiggle');
};
const wiggleEnd = (e: React.AnimationEvent<HTMLDivElement>) => {
  e.currentTarget.classList.remove('icon-wiggle');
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
            <div className={`shop-item ${s.sold ? 'sold' : ''}`} key={i} onPointerDown={wiggle} onAnimationEnd={wiggleEnd}>
              {sale && <span className="sale-tag">SALE</span>}
              <div className="relic-icon"><GameIcon name={s.relic.icon} size={1.6} /></div>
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
      <div className="shop-groups">
      <div className="shop-group">
      <h3>Packs</h3>
      <div className="shop-grid">
        {shop.packs.map((p, i) => {
          const cost = priceFor(run, shop, `packs:${i}`, p.price);
          const sale = shop.saleKey === `packs:${i}`;
          return (
            <div className={`shop-item ${p.sold ? 'sold' : ''}`} key={i} onPointerDown={wiggle} onAnimationEnd={wiggleEnd}>
              {sale && <span className="sale-tag">SALE</span>}
              <div className="relic-icon"><GameIcon name={p.pack === 'small' ? 'envelope' : 'package'} size={1.6} /></div>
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
      </div>
      </div>
      <div className="shop-group">
      <h3>Consumable</h3>
      <div className="shop-grid">
        <div className={`shop-item ${shop.consumable.sold ? 'sold' : ''}`} onPointerDown={wiggle} onAnimationEnd={wiggleEnd}>
          {shop.saleKey === 'consumable:0' && <span className="sale-tag">SALE</span>}
          <div className="relic-icon"><GameIcon name={cInfo.icon} size={1.6} /></div>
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
  const [info, setInfo] = useState<Card | null>(null);
  const [staged, setStaged] = useState<number[]>([]);
  const pack = run.shop?.packs[run.packOpen ?? -1];
  if (!pack) return null;
  const need = pack.pack === 'small' ? BALANCE.smallPackPicks : BALANCE.bigPackPicks;
  const confirm = () => {
    for (const id of staged) dispatch({ type: 'PACK_PICK', cardId: id });
    setStaged([]);
  };
  return (
    <>
    <Modal title={`${pack.pack === 'small' ? 'Small Pack' : 'Big Pack'} — pick ${need}`}
      footer={<>
        {need > 1 && (
          <button disabled={staged.length !== need} onClick={confirm}>
            Take{staged.length ? ` (${staged.length}/${need})` : ''}
          </button>
        )}
        <button className="secondary" onClick={() => dispatch({ type: 'PACK_SKIP' })}>Skip</button>
      </>}>
        <div className="pack-cards">
          {pack.cards.map(cd => (
            <div key={cd.id} className={staged.includes(cd.id) ? 'selected-wrap' : ''}>
              <CardView card={cd} modTip playable onClick={() => setInfo(cd)} />
            </div>
          ))}
          {pack.cards.length === 0 && <p>None left.</p>}
        </div>
    </Modal>
      {info && (
        <CardInfoPopup card={info} verb="Take"
          selected={staged.includes(info.id)}
          selectDisabled={!staged.includes(info.id) && staged.length >= need}
          selectDisabledText={`You can keep ${need} — deselect one first`}
          onSelect={() => {
            if (need === 1) {
              dispatch({ type: 'PACK_PICK', cardId: info.id });
            } else {
              setStaged(s => s.includes(info.id) ? s.filter(x => x !== info.id) : s.length < need ? [...s, info.id] : s);
            }
            setInfo(null);
          }}
          onClose={() => setInfo(null)} />
      )}
    </>
  );
}
