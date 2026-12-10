import type { Card } from '../game/types';
import { MODIFIER_INFO, rankLabel, SUIT_SYMBOL } from '../game/types';
import { CardView } from './CardView';

interface Props {
  card: Card;
  /** action verb, e.g. "Take", "Remove", "Copy" — omit for info-only */
  verb?: string;
  /** popup is toggling an already-selected card */
  selected?: boolean;
  onSelect?: () => void;
  onClose: () => void;
}

export function CardInfoPopup({ card, verb, selected, onSelect, onClose }: Props) {
  const mod = card.modifier ? MODIFIER_INFO[card.modifier] : null;
  const points = card.rank === 'joker' ? 0 : card.rank;
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal card-info" onClick={e => e.stopPropagation()}>
        <div className="card-info-card">
          <CardView card={card} />
        </div>
        <div className="stat-line"><span>Card</span><span>{rankLabel(card)}{card.suit !== 'joker' ? SUIT_SYMBOL[card.suit] : ' (Joker)'}</span></div>
        <div className="stat-line"><span>Points</span><span>{points}</span></div>
        <div className="stat-line"><span>Modifier</span><span>{mod ? `${mod.name}: ${mod.desc}` : card.rank === 'joker' ? 'Joker' : 'No modifier'}</span></div>
        {card.rank === 'joker' && <div className="stat-line"><span>Wild</span><span>Matches anything</span></div>}
        <div className="row">
          {verb && onSelect && (
            <button onClick={onSelect}>{selected ? 'Deselect' : verb}</button>
          )}
          <button className="secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
