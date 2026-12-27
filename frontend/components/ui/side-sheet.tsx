"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Panel that slides in from the right. The page behind it stays put and cannot be focused.
 * Set `closing` to slide it out, then remove it in `onClosed`; this way saving closes as smoothly
 * as the close button does. */
export function SideSheet({ title, subtitle, onClose, closing, onClosed, busy, children }: {
  title: string; subtitle: string; onClose: () => void; closing: boolean; onClosed: () => void; busy: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const closed = useRef(onClosed);
  useEffect(() => {
    closed.current = onClosed;
  });
  useEffect(() => {
    if (!closing) return;
    // A timer rather than animationend, which never fires when motion is off or the tab is hidden.
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => closed.current(), still ? 0 : 260);
    return () => clearTimeout(timer);
  }, [closing]);
  return (
    <dialog
      ref={ref}
      className="asset-sheet"
      data-closing={closing || undefined}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
      aria-labelledby="asset-sheet-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    >
      <div className="asset-sheet-inner">
        <header className="asset-sheet-header">
          <div><h2 id="asset-sheet-title">{title}</h2><p>{subtitle}</p></div>
          <button type="button" className="asset-sheet-close" aria-label="Close" disabled={busy} onClick={onClose}><X size={19} /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
