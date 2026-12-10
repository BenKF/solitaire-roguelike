import { useRef, useState } from 'react';
import type { Card } from '../game/types';
import { SUIT_SYMBOL, rankLabel, isRed, MODIFIER_INFO } from '../game/types';
import { Tip } from './Tip';

interface Props {
  card?: Card; // undefined = face-down back
  faceDown?: boolean;
  disabled?: boolean;
  playable?: boolean;
  active?: boolean;
  size?: 'normal' | 'combo' | 'small';
  onClick?: () => void;
  style?: React.CSSProperties;
  /** show a tap/hover Tip describing the modifier badge */
  modTip?: boolean;
}

export function CardView({ card, faceDown, disabled, playable, active, size = 'normal', onClick, style, modTip }: Props) {
  const [tipOpen, setTipOpen] = useState(false);
  const badgeRef = useRef<HTMLDivElement>(null);
  if (faceDown || !card) {
    return <div className={`card back ${size === 'combo' ? 'combo-card' : size === 'small' ? 'small' : ''}`} style={style} />;
  }
  const cls = [
    'card',
    size === 'combo' ? 'combo-card' : size === 'small' ? 'small' : '',
    isRed(card) ? 'red' : '',
    card.rank === 'joker' ? 'joker-card' : '',
    card.modifier === 'mega' ? 'mega' : '',
    disabled ? 'disabled-card' : '',
    playable ? 'playable' : '',
    active ? 'active' : '',
  ].filter(Boolean).join(' ');
  const suit = card.modifier === 'wildsuit' ? '🌈' : SUIT_SYMBOL[card.suit];
  const mod = card.modifier ? MODIFIER_INFO[card.modifier] : null;
  return (
    <div className={cls} style={style} onClick={onClick} role={onClick ? 'button' : undefined}>
      <div className="corner tl"><span>{rankLabel(card)}</span>{card.suit !== 'joker' && <span>{suit}</span>}</div>
      <div className="pip">{suit}</div>
      <div className="corner br"><span>{rankLabel(card)}</span>{card.suit !== 'joker' && <span>{suit}</span>}</div>
      {mod && (
        <div
          ref={badgeRef}
          className="badge"
          onClick={modTip ? (e) => { e.stopPropagation(); setTipOpen(o => !o); } : undefined}
        >
          {mod.badge}
          {modTip && (
            <Tip open={tipOpen} anchor={badgeRef.current} className="relic-tip">
              {mod.desc}
            </Tip>
          )}
        </div>
      )}
    </div>
  );
}
