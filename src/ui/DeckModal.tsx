import { useState } from 'react';
import type { Card, Suit, CardModifier } from '../game/types';
import { SUITS, SUIT_SYMBOL, RANK_LABEL, MODIFIER_INFO } from '../game/types';
import type { DeckPicker, Action } from '../game/run';
import { pickerTitle } from '../game/run';
import { CardView } from './CardView';
import { CardInfoPopup } from './CardInfoPopup';
import { Modal } from './Modal';

const VERB: Record<string, string> = {
  remove: 'Remove', upgrade: 'Upgrade', copy: 'Copy', alter: 'Alter',
  purge: 'Remove', duplicator: 'Copy', 'secret-remove': 'Remove', 'rest-upgrade': 'Upgrade',
};

interface Props {
  deck: Card[];
  title?: string;
  picker?: DeckPicker | null;
  dispatch?: (a: Action) => void;
  /** shop Upgrade service: the modifier it would set */
  upgradeModifier?: CardModifier;
  onClose: () => void;
}

export function DeckModal({ deck, title = 'Your Deck', picker, dispatch, upgradeModifier, onClose }: Props) {
  const [info, setInfo] = useState<Card | null>(null);
  const [staged, setStaged] = useState<number[]>([]);
  const groups = ([
    ...SUITS.map(suit => ({
      suit: suit as Suit | 'joker',
      cards: deck.filter(c => c.suit === suit).sort((a, b) => (a.rank as number) - (b.rank as number)),
    })),
    { suit: 'joker' as const, cards: deck.filter(c => c.suit === 'joker') },
  ] as { suit: Suit | 'joker'; cards: Card[] }[]).filter(g => g.cards.length > 0);

  const picking = !!picker && !!dispatch;
  const multiMode = picker?.mode === 'purge' || picker?.mode === 'secret-remove';
  const pickable = (c: Card) => {
    if (!picker) return true; // plain view: info popup on any card
    if (picker.step === 'alter-apply' || picker.step === 'modifier') return false;
    switch (picker.mode) {
      case 'upgrade': return c.rank !== 'joker' && !(upgradeModifier && c.modifier === upgradeModifier);
      case 'alter': case 'rest-upgrade': return c.rank !== 'joker';
      default: return true;
    }
  };
  const verb = picker ? VERB[picker.mode] : undefined;

  const pickNote = (c: Card): string | null => {
    if (picker?.mode === 'upgrade' && upgradeModifier && c.modifier === upgradeModifier)
      return `Already has ${MODIFIER_INFO[upgradeModifier].name}`;
    return null;
  };
  const onCardTap = (c: Card) => setInfo(c);
  const confirm = () => {
    if (verb && staged.length) {
      for (const id of staged) dispatch!({ type: 'PICK_DECK_CARD', cardId: id });
      dispatch!({ type: 'DONE_PICKING' });
    } else {
      dispatch!({ type: 'DONE_PICKING' });
    }
    setStaged([]);
  };
  const onSelect = () => {
    if (!info) return;
    setInfo(null);
    if (!picking || !verb) return; // info-only
    if (multiMode) {
      setStaged(s => s.includes(info.id) ? s.filter(x => x !== info.id) : [...s, info.id]);
    } else {
      dispatch!({ type: 'PICK_DECK_CARD', cardId: info.id });
      setStaged([]);
    }
  };

  return (
    <>
    <Modal onClose={picker ? undefined : onClose}
      title={<>{picker ? pickerTitle(picker) : title} — {deck.length} cards</>}
      footer={<>
        {multiMode && (
          <button disabled={!staged.length} onClick={confirm}>
            Confirm{staged.length ? ` (${staged.length})` : ''}
          </button>
        )}
        <button className="secondary" onClick={picker ? () => { setStaged([]); dispatch!({ type: 'CANCEL_PICKER' }); } : onClose}>
          {picker ? 'Cancel' : 'Close'}
        </button>
      </>}>
        {picking && picker!.step === 'card' && <p>Tap a card for details{multiMode ? ', Select/Deselect, then Confirm' : ''}.</p>}

        {picker?.step === 'alter-apply' && (
          <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
            {SUITS.map(suit => {
              const card = deck.find(c => c.id === picker.cardId);
              const same = !!card && card.suit === suit;
              return (
                <button key={suit} className="secondary" disabled={same}
                  title={same ? 'Already this suit' : undefined}
                  onClick={() => dispatch!({ type: 'ALTER_APPLY', kind: 'suit', suit })}>
                  {SUIT_SYMBOL[suit]}
                </button>
              );
            })}
            <button className="secondary" onClick={() => dispatch!({ type: 'ALTER_APPLY', kind: 'rank', dir: -1 })}>Rank −1</button>
            <button className="secondary" onClick={() => dispatch!({ type: 'ALTER_APPLY', kind: 'rank', dir: 1 })}>Rank +1</button>
          </div>
        )}
        {picker?.step === 'modifier' && (
          <div className="row" style={{ justifyContent: 'center' }}>
            {(['mult2', 'points10'] as CardModifier[]).map(m => {
              const card = deck.find(c => c.id === picker.cardId);
              const has = !!card && card.modifier === m;
              return (
                <button key={m} disabled={has}
                  title={has ? `Already has ${MODIFIER_INFO[m].name}` : undefined}
                  onClick={() => dispatch!({ type: 'REST_MODIFIER', modifier: m })}>
                  {MODIFIER_INFO[m].badge} — {MODIFIER_INFO[m].desc}
                </button>
              );
            })}
          </div>
        )}

        <div className="deck-grid">
          {groups.map(g => (
            <div className="suit-group" key={g.suit}>
              <h4>{g.suit === 'joker' ? '★ Jokers' : `${SUIT_SYMBOL[g.suit]} ${g.suit[0].toUpperCase()}${g.suit.slice(1)}`}</h4>
              <div className="suit-cards">
                {g.cards.map(card => (
                  <div key={card.id}
                    className={staged.includes(card.id) ? 'selected-wrap' : pickable(card) ? 'removable-wrap' : ''}
                    style={picker && !pickable(card) ? { opacity: .45 } : undefined}>
                    <CardView card={card} size="small"
                      playable={pickable(card)}
                      onClick={picker && (pickable(card) || pickNote(card)) ? () => onCardTap(card) : !picker ? () => onCardTap(card) : undefined} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
    </Modal>
    {info && (
      <CardInfoPopup card={info} verb={verb}
        selected={staged.includes(info.id)}
        note={pickNote(info) ?? undefined}
        onSelect={verb && !pickNote(info) ? onSelect : undefined}
        onClose={() => setInfo(null)} />
    )}
  </>
  );
}

export function cardName(c: Card): string {
  return `${RANK_LABEL[c.rank as number] ?? 'JKR'}${SUIT_SYMBOL[c.suit]}`;
}
