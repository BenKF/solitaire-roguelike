import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** True on devices with a real hover capability (mouse/trackpad). */
export const canHover = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;

/**
 * Dismiss helper: calls `close` on any pointerdown outside elements matching
 * `selector`. Include '.tip-pop' so clicks inside the portal count as inside.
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
  /** element the tip is anchored to */
  anchor: Element | null;
  children: ReactNode;
  className?: string;
}

/**
 * Anchored popover rendered through a portal with position:fixed, so it is
 * never clipped by overflow containers. Centres under the anchor, clamps to
 * the viewport (8px margin) and flips above when there's no room below.
 */
export function Tip({ open, anchor, children, className = '' }: TipProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !anchor) return;
    const place = () => {
      const el = ref.current;
      if (!el) return;
      const r = anchor.getBoundingClientRect();
      const w = el.offsetWidth, h = el.offsetHeight;
      const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
      let top = r.bottom + 6;
      if (top + h > window.innerHeight - 8) top = r.top - h - 6;
      setPos({ left, top: Math.max(8, top) });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, anchor]);
  if (!open) return null;
  return createPortal(
    <div
      ref={ref}
      className={`tip-pop ${className}`}
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0, visibility: 'hidden' }}
      role="tooltip"
    >
      {children}
    </div>,
    document.body,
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
