"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Panel that slides in from the right. The page behind it stays put and cannot be focused. */
export function SideSheet({ title, subtitle, onClose, busy, children }: {
  title: string; subtitle: string; onClose: () => void; busy: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className="asset-sheet" aria-labelledby="asset-sheet-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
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
