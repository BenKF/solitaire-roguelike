import { useEffect, useState, type ReactNode } from 'react';

/** True on devices with a real hover capability (mouse/trackpad). */
export const canHover = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;

/**
 * Dismiss helper: calls `close` on any pointerdown outside elements matching
 * `selector`. Attach once per tip/popover owner.
 */
export function useOutsideClose(open: boolean, selector: string, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: PointerEvent) => {
      if (!(e.target as Element).closest(selector)) close();
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [open, selector, close]);
}

interface TipProps {
  open: boolean;
  /** position relative to the positioned parent (percent or px strings) */
  x: string;
  y: string;
  children: ReactNode;
  className?: string;
}

/** Anchored popover — visibility fully controlled by `open` (works for tap AND
 *  hover, since callers drive it from state, not :hover). */
export function Tip({ open, x, y, children, className = '' }: TipProps) {
  if (!open) return null;
  return (
    <div className={`tip-pop ${className}`} style={{ left: x, top: y }} role="tooltip">
      {children}
    </div>
  );
}

/** Shared open state for "only one tip at a time" UIs. `pinned` = opened by a
 *  tap/click; unpinned tips (hover) close on mouseleave but a pinned one stays
 *  until toggled or dismissed. */
export function useTipState() {
  const [tip, setTip] = useState<{ id: string; pinned: boolean } | null>(null);
  return {
    openId: tip?.id ?? null,
    pinned: tip?.pinned ?? false,
    toggle: (id: string) => setTip(cur => (cur?.id === id && cur.pinned ? null : { id, pinned: true })),
    open: (id: string) => setTip({ id, pinned: false }),
    close: () => setTip(null),
    closeIfUnpinned: (id: string) => setTip(cur => (cur?.id === id && !cur.pinned ? null : cur)),
  };
}
