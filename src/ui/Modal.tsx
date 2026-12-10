import type { ReactNode } from 'react';

interface Props {
  title: ReactNode;
  children: ReactNode;
  /** footer buttons (Cancel/Confirm/Done…) — always visible */
  footer?: ReactNode;
  /** clicking the backdrop closes — omit for mandatory choices */
  onClose?: () => void;
  className?: string;
}

/** Pinned title + pinned footer; only the body scrolls. */
export function Modal({ title, children, footer, onClose, className = '' }: Props) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className={`modal ${className}`} onClick={e => e.stopPropagation()}>
        <h3 className="modal-title">{title}</h3>
        <div className="modal-body">{children}</div>
        {footer !== undefined && <div className="modal-foot row">{footer}</div>}
      </div>
    </div>
  );
}
