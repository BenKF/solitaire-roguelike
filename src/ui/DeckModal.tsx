import type { Card, Suit } from '../game/types';
import { SUITS, SUIT_SYMBOL, RANK_LABEL } from '../game/types';
import { CardView } from './CardView';

interface Props {
  deck: Card[];
  title?: string;
  removable?: boolean;
  onRemove?: (cardId: number) => void;
  onClose: () => void;
}

export function DeckModal({ deck, title = 'Your Deck', removable, onRemove, onClose }: Props) {
  const groups = ([
    ...SUITS.map(suit => ({
      suit: suit as Suit | 'joker',
      cards: deck.filter(c => c.suit === suit).sort((a, b) => (a.rank as number) - (b.rank as number)),
    })),
    { suit: 'joker' as const, cards: deck.filter(c => c.suit === 'joker') },
  ] as { suit: Suit | 'joker'; cards: Card[] }[]).filter(g => g.cards.length > 0);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>{title} — {deck.length} cards</h3>
        {removable && <p>Tap a card to remove it.</p>}
        <div className="deck-grid">
          {groups.map(g => (
            <div className="suit-group" key={g.suit}>
              <h4>{g.suit === 'joker' ? '★ Jokers' : `${SUIT_SYMBOL[g.suit]} ${g.suit[0].toUpperCase()}${g.suit.slice(1)}`}</h4>
              <div className="suit-cards">
                {g.cards.map(card => (
                  <div key={card.id} onClick={removable ? () => onRemove?.(card.id) : undefined}
                    className={removable ? 'removable-wrap' : ''}>
                    <CardView card={card} size="small"
                      playable={removable}
                      onClick={removable ? () => onRemove?.(card.id) : undefined} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="row"><button onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

export function cardName(c: Card): string {
  return `${RANK_LABEL[c.rank as number] ?? 'JKR'}${SUIT_SYMBOL[c.suit]}`;
}
