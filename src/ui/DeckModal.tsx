import { useState } from 'react';
import type { Card, Suit, CardModifier } from '../game/types';
import { SUITS, SUIT_SYMBOL, RANK_LABEL, MODIFIER_INFO } from '../game/types';
import type { DeckPicker, Action } from '../game/run';
import { pickerTitle } from '../game/run';
import { CardView } from './CardView';
import { CardInfoPopup } from './CardInfoPopup';

const VERB: Record<string, string> = {
  remove: 'Remove', upgrade: 'Upgrade', copy: 'Copy', alter: 'Alter',
  purge: 'Remove', duplicator: 'Copy', 'secret-remove': 'Remove', 'rest-upgrade': 'Upgrade',
};

interface Props {
  deck: Card[];
  title?: string;
  picker?: DeckPicker | null;
  dispatch?: (a: Action) => void;
  onClose: () => void;
}

export function DeckModal({ deck, title = 'Your Deck', picker, dispatch, onClose }: Props) {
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
      case 'upgrade': case 'alter': case 'rest-upgrade': return c.rank !== 'joker';
      default: return true;
    }
  };
  const verb = picker ? VERB[picker.mode] : undefined;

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
    <div className="modal-back" onClick={picker ? undefined : onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>{picker ? pickerTitle(picker) : title} — {deck.length} cards</h3>
        {picking && picker!.step === 'card' && <p>Tap a card for details{multiMode ? ', Select/Deselect, then Confirm' : ''}.</p>}

        {picker?.step === 'alter-apply' && (
          <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
            {SUITS.map(suit => (
              <button key={suit} className="secondary"
                onClick={() => dispatch!({ type: 'ALTER_APPLY', kind: 'suit', suit })}>
                {SUIT_SYMBOL[suit]}
              </button>
            ))}
            <button className="secondary" onClick={() => dispatch!({ type: 'ALTER_APPLY', kind: 'rank', dir: -1 })}>Rank −1</button>
            <button className="secondary" onClick={() => dispatch!({ type: 'ALTER_APPLY', kind: 'rank', dir: 1 })}>Rank +1</button>
          </div>
        )}
        {picker?.step === 'modifier' && (
          <div className="row" style={{ justifyContent: 'center' }}>
            {(['mult2', 'points10'] as CardModifier[]).map(m => (
              <button key={m} onClick={() => dispatch!({ type: 'REST_MODIFIER', modifier: m })}>
                {MODIFIER_INFO[m].badge} — {MODIFIER_INFO[m].desc}
              </button>
            ))}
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
                      onClick={pickable(card) ? () => onCardTap(card) : undefined} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="row">
          {multiMode && (
            <button disabled={!staged.length} onClick={confirm}>
              Confirm{staged.length ? ` (${staged.length})` : ''}
            </button>
          )}
          <button className="secondary" onClick={picker ? () => { setStaged([]); dispatch!({ type: 'CANCEL_PICKER' }); } : onClose}>
            {picker ? 'Cancel' : 'Close'}
          </button>
        </div>
      </div>
      {info && (
        <CardInfoPopup card={info} verb={verb}
          selected={staged.includes(info.id)}
          onSelect={verb ? onSelect : undefined}
          onClose={() => setInfo(null)} />
      )}
    </div>
  );
}

export function cardName(c: Card): string {
  return `${RANK_LABEL[c.rank as number] ?? 'JKR'}${SUIT_SYMBOL[c.suit]}`;
}
