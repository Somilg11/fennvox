"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
type Option = { value: string; label: string };
export function Select({
  value,
  options,
  onValueChange,
  disabled = false,
  "aria-label": label,
  className = "",
}: {
  value: string;
  options: Option[];
  onValueChange: (value: string) => void;
  disabled?: boolean;
  "aria-label": string;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState({
    top: 0,
    left: 0,
    width: 180,
    maxHeight: 250,
  });
  const search = useRef({ text: "", at: 0 });
  const current = options.find((option) => option.value === value);
  function close(focus = false) {
    setOpen(false);
    if (focus) trigger.current?.focus({ preventScroll: true });
  }
  function show(index = options.findIndex((option) => option.value === value)) {
    if (disabled || !options.length || !trigger.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 190), window.innerWidth - 24);
    const estimated = Math.min(options.length * 36 + 10, 250);
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const flip = below < estimated && above > below;
    const maxHeight = Math.max(50, Math.min(250, flip ? above : below));
    setPosition({
      top: flip
        ? Math.max(8, rect.top - Math.min(estimated, maxHeight) - 6)
        : rect.bottom + 6,
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      width,
      maxHeight,
    });
    setActive(Math.max(0, index));
    setOpen(true);
  }
  function choose(index: number) {
    if (options[index]) onValueChange(options[index].value);
    close(true);
  }
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      list.current
        ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
        ?.focus({ preventScroll: true }),
    );
    const outside = (event: PointerEvent) => {
      if (
        !trigger.current?.contains(event.target as Node) &&
        !list.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && list.current?.contains(event.target))
        return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [open, active]);
  function navigate(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key === "Tab") {
      close(true);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose(active);
      return;
    }
    let next = active;
    if (event.key === "ArrowDown") next = (active + 1) % options.length;
    else if (event.key === "ArrowUp")
      next = (active - 1 + options.length) % options.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = options.length - 1;
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
      const now = event.timeStamp;
      const text =
        now - search.current.at < 600
          ? search.current.text + event.key
          : event.key;
      search.current = { text, at: now };
      const match = options.findIndex((option) =>
        option.label.toLowerCase().startsWith(text.toLowerCase()),
      );
      if (match >= 0) next = match;
    } else return;
    event.preventDefault();
    setActive(next);
    const element = list.current?.querySelector<HTMLElement>(
      `[data-index="${next}"]`,
    );
    if (element && list.current) {
      const top = element.offsetTop,
        bottom = top + element.offsetHeight;
      if (top < list.current.scrollTop) list.current.scrollTop = top;
      else if (bottom > list.current.scrollTop + list.current.clientHeight)
        list.current.scrollTop = bottom - list.current.clientHeight;
    }
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`fv-select-trigger ${className}`}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            show(
              event.key === "End"
                ? options.length - 1
                : event.key === "Home"
                  ? 0
                  : undefined,
            );
          }
        }}
      >
        <span>{current?.label || "Select"}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={list}
            id={id}
            role="listbox"
            aria-label={label}
            className="fv-select-menu"
            style={position}
            onKeyDown={navigate}
          >
            {options.map((option, index) => (
              <button
                key={option.value}
                type="button"
                role="option"
                data-index={index}
                aria-selected={value === option.value}
                tabIndex={active === index ? 0 : -1}
                className={active === index ? "is-active" : ""}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(index)}
              >
                <span>{option.label}</span>
                {value === option.value && (
                  <Check size={13} aria-hidden="true" />
                )}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
