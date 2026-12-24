"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
export function StageDialog({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [closing, setClosing] = useState(false);
  function requestClose() {
    if (closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onClose();
      return;
    }
    setClosing(true);
    // Keep the modal and focus trap mounted until the exit animation finishes.
    closeTimer.current = setTimeout(onClose, 200);
  }
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      element?.close();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="stage-dialog"
      aria-label="Architecture stage details"
      data-closing={closing || undefined}
      onAnimationEnd={(event) => {
        if (
          event.target === event.currentTarget &&
          event.animationName === "stage-dialog-leave"
        )
          onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div className="stage-dialog-content">
        <button
          type="button"
          className="stage-dialog-close"
          aria-label="Close stage details"
          onClick={requestClose}
        >
          <X size={17} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
