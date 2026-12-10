import type { Card } from '../game/types';
import { MODIFIER_INFO, rankLabel, SUIT_SYMBOL } from '../game/types';
import { CardView } from './CardView';
import { Modal } from './Modal';

interface Props {
  card: Card;
  /** action verb, e.g. "Take", "Remove", "Copy" — omit for info-only */
  verb?: string;
  /** popup is toggling an already-selected card */
  selected?: boolean;
  /** extra reason line shown when the card can't be picked */
  note?: string;
  selectDisabled?: boolean;
  selectDisabledText?: string;
  onSelect?: () => void;
  onClose: () => void;
}

export function CardInfoPopup({ card, verb, selected, note, selectDisabled, selectDisabledText, onSelect, onClose }: Props) {
  const mod = card.modifier ? MODIFIER_INFO[card.modifier] : null;
  const points = card.rank === 'joker' ? 0 : card.rank;
  return (
    <Modal className="card-info" onClose={onClose}
      title={`${rankLabel(card)}${card.suit !== 'joker' ? SUIT_SYMBOL[card.suit] : ' (Joker)'}`}
      footer={<>
        {verb && onSelect && (
          <button disabled={selectDisabled} title={selectDisabled ? selectDisabledText : undefined}
            onClick={onSelect}>{selected ? 'Deselect' : verb}</button>
        )}
        <button className="secondary" onClick={onClose}>Cancel</button>
      </>}>
      <div className="card-info-card">
        <CardView card={card} />
      </div>
      <div className="stat-line"><span>Points</span><span>{points}</span></div>
      <div className="stat-line"><span>Modifier</span><span>{mod ? `${mod.name}: ${mod.desc}` : card.rank === 'joker' ? 'Joker' : 'No modifier'}</span></div>
      {card.rank === 'joker' && <div className="stat-line"><span>Wild</span><span>Matches anything</span></div>}
      {note && <div className="stat-line"><span>Note</span><span>{note}</span></div>}
      {selectDisabled && selectDisabledText && <div className="stat-line"><span>Limit</span><span>{selectDisabledText}</span></div>}
    </Modal>
  );
}
