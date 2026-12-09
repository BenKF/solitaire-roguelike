import type { Card } from '../game/types';
import { SUIT_SYMBOL, rankLabel, isRed } from '../game/types';

interface Props {
  card?: Card; // undefined = face-down back
  faceDown?: boolean;
  disabled?: boolean;
  playable?: boolean;
  active?: boolean;
  size?: 'normal' | 'combo' | 'small';
  onClick?: () => void;
  style?: React.CSSProperties;
}

export function CardView({ card, faceDown, disabled, playable, active, size = 'normal', onClick, style }: Props) {
  if (faceDown || !card) {
    return <div className={`card back ${size === 'combo' ? 'combo-card' : size === 'small' ? 'small' : ''}`} style={style} />;
  }
  const cls = [
    'card',
    size === 'combo' ? 'combo-card' : size === 'small' ? 'small' : '',
    isRed(card) ? 'red' : '',
    disabled ? 'disabled-card' : '',
    playable ? 'playable' : '',
    active ? 'active' : '',
  ].filter(Boolean).join(' ');
  const suit = SUIT_SYMBOL[card.suit];
  return (
    <div className={cls} style={style} onClick={onClick} role={onClick ? 'button' : undefined}>
      <div className="corner tl"><span>{rankLabel(card)}</span><span>{suit}</span></div>
      <div className="pip">{suit}</div>
      <div className="corner br"><span>{rankLabel(card)}</span><span>{suit}</span></div>
      {card.modifier === 'mult2' && <div className="badge">+2×</div>}
      {card.modifier === 'points10' && <div className="badge">+10</div>}
    </div>
  );
}
