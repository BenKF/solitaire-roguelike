import type { Card, Suit, CardModifier } from '../game/types';
import { SUITS, SUIT_SYMBOL, RANK_LABEL, MODIFIER_INFO } from '../game/types';
import type { DeckPicker, Action } from '../game/run';
import { pickerTitle } from '../game/run';
import { CardView } from './CardView';

interface Props {
  deck: Card[];
  title?: string;
  picker?: DeckPicker | null;
  dispatch?: (a: Action) => void;
  onClose: () => void;
}

export function DeckModal({ deck, title = 'Your Deck', picker, dispatch, onClose }: Props) {
  const groups = ([
    ...SUITS.map(suit => ({
      suit: suit as Suit | 'joker',
      cards: deck.filter(c => c.suit === suit).sort((a, b) => (a.rank as number) - (b.rank as number)),
    })),
    { suit: 'joker' as const, cards: deck.filter(c => c.suit === 'joker') },
  ] as { suit: Suit | 'joker'; cards: Card[] }[]).filter(g => g.cards.length > 0);

  const picking = !!picker && !!dispatch;
  const pickable = (c: Card) => {
    if (!picker) return false;
    if (picker.step === 'alter-apply' || picker.step === 'modifier') return c.id === picker.cardId;
    switch (picker.mode) {
      case 'upgrade': case 'alter': case 'rest-upgrade': return c.rank !== 'joker';
      default: return true;
    }
  };
  const onPick = (id: number) => dispatch?.({ type: 'PICK_DECK_CARD', cardId: id });
  const doneMode = picker?.mode === 'purge' || picker?.mode === 'secret-remove';

  return (
    <div className="modal-back" onClick={picker ? undefined : onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>{picker ? pickerTitle(picker) : title} — {deck.length} cards</h3>
        {picking && picker!.step === 'card' && <p>Tap a card.</p>}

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
                  <div key={card.id} className={pickable(card) ? 'removable-wrap' : ''}
                    style={picker && !pickable(card) ? { opacity: .45 } : undefined}>
                    <CardView card={card} size="small" modTip
                      playable={pickable(card)}
                      onClick={pickable(card) ? () => onPick(card.id) : undefined} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="row">
          {doneMode && (
            <button onClick={() => dispatch!({ type: 'DONE_PICKING' })}>Done</button>
          )}
          <button className="secondary" onClick={picker ? () => dispatch!({ type: 'CANCEL_PICKER' }) : onClose}>
            {picker ? 'Cancel' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function cardName(c: Card): string {
  return `${RANK_LABEL[c.rank as number] ?? 'JKR'}${SUIT_SYMBOL[c.suit]}`;
}
