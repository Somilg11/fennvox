"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ClipboardList, Copy, Factory, History, LogOut, Menu, ShieldCheck, X } from "lucide-react";
import { api } from "@/lib/use-voice";
import { FennMascot } from "./ui/fenn-mascot";
import { MachineList } from "./machine-list";
import { PermissionsDashboard } from "./permissions-dashboard";
import { SessionHistory } from "./session-history";
import { TicketBoard } from "./ticket-board";
import { ViewBoundary } from "./view-boundary";

const views = {
  tickets: { label: "Tickets", text: "Fix the machine, then mark its ticket done.", icon: ClipboardList },
  calls: { label: "Calls", text: "What each caller said, and what was checked and raised.", icon: History },
  machines: { label: "Machines", text: "Callers can report the machines on this list.", icon: Factory },
  rules: { label: "Rules", text: "Choose what the voice helper may do on its own.", icon: ShieldCheck },
} as const;
type View = keyof typeof views;
type Admin = { name: string; company: { id: string; name: string } };

function SignIn({ onSignedIn }: { onSignedIn: (admin: Admin) => void }) {
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // The landing page links straight to creating a company.
    const timer = setTimeout(() => setCreating(window.location.hash === "#new"), 0);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="sign-in">
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const body = Object.fromEntries(new FormData(event.currentTarget));
          setBusy(true);
          setError(null);
          try {
            onSignedIn(await api<Admin>(creating ? "sign-up" : "sign-in", { method: "POST", body }));
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Could not sign in.");
            setBusy(false);
          }
        }}
      >
        <FennMascot size={72} expression={creating ? "welcome" : "locked"} />
        <h1>{creating ? "Add your company" : "Admin sign in"}</h1>
        <p>{creating ? "You get one link for calls and one ticket board, shared by everyone who works there." : "Workers do not need this. They use your company link."}</p>
        <label>Company name
          <input name="company" autoComplete="organization" required minLength={2} maxLength={60} />
        </label>
        <label>Your name <small>Shown on tickets you finish.</small>
          <input name="name" autoComplete="name" required maxLength={60} />
        </label>
        <label>Password {creating && <small>At least 8 characters. Keep it safe, it cannot be recovered yet.</small>}
          <input name="password" type="password" autoComplete={creating ? "new-password" : "current-password"} required minLength={creating ? 8 : 1} maxLength={200} />
        </label>
        {error && <p className="sign-in-error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? "One moment…" : creating ? "Create company" : "Sign in"}</button>
        <button type="button" className="sign-in-switch" onClick={() => { setCreating(!creating); setError(null); }}>
          {creating ? "I already have a company" : "Add a new company"}
        </button>
      </form>
    </main>
  );
}

function ShareLink({ path, label }: { path: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="share-link">
      <Link href={path} target="_blank">{label} <ArrowUpRight size={14} /></Link>
      <button
        type="button"
        aria-label={`Copy link: ${label}`}
        onClick={async () => {
          await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? <Check size={15} /> : <Copy size={15} />} <span role="status">{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
}

export function AdminDashboard() {
  const [admin, setAdmin] = useState<Admin | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [view, showView] = useState<View>("tickets");
  const [navOpen, setNavOpen] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const check = useCallback(() => {
    api<Admin>("me")
      .then((value) => {
        setAdmin(value);
        setProblem(null);
      })
      .catch((reason: Error & { status?: number }) => {
        if (reason.status === 401) setAdmin(null);
        else setProblem(reason.message);
      });
  }, []);
  useEffect(() => {
    check();
    // A sign-in lasts 12 hours, so notice when it ends while the page stays open.
    const timer = setInterval(() => !document.hidden && check(), 60000);
    return () => clearInterval(timer);
  }, [check]);
  // Each view has its own address, so reload and Back return to it.
  useEffect(() => {
    const restore = () => {
      const requested = new URLSearchParams(window.location.search).get("view") || "tickets";
      if (Object.hasOwn(views, requested)) showView(requested as View);
      setNavOpen(false);
    };
    const timer = setTimeout(restore, 0);
    window.addEventListener("popstate", restore);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", restore);
    };
  }, []);
  useEffect(() => {
    if (!navOpen) return;
    const menu = menuRef.current;
    closeRef.current?.focus();
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setNavOpen(false);
    // Rotating or resizing to the desktop layout must not leave the page inert.
    const desktop = window.matchMedia("(min-width: 961px)");
    const leave = () => setNavOpen(false);
    document.addEventListener("keydown", escape);
    desktop.addEventListener("change", leave);
    return () => {
      document.removeEventListener("keydown", escape);
      desktop.removeEventListener("change", leave);
      menu?.focus();
    };
  }, [navOpen]);
  if (admin === undefined)
    return (
      <main className="sign-in">
        <div role={problem ? "alert" : "status"}>
          <FennMascot size={72} expression={problem ? "offline" : "loading"} />
          <p>{problem || "Loading…"}</p>
          {problem && <button type="button" onClick={check}>Try again</button>}
        </div>
      </main>
    );
  if (admin === null) return <SignIn onSignedIn={setAdmin} />;
  return (
    <div className="app-shell" data-nav-open={navOpen}>
      <div className="nav-scrim" aria-hidden="true" onClick={() => setNavOpen(false)} />
      <aside id="admin-nav" className="sidebar" aria-label="Admin navigation">
        <button ref={closeRef} type="button" className="nav-close" aria-label="Close navigation" onClick={() => setNavOpen(false)}><X size={20} /></button>
        <Link className="brand" href="/" aria-label="fennvox home">
          <Image src="/brand/fennvox-mark.png" unoptimized width={42} height={42} alt="" />
          <span>fennvox<span className="brand-dot">.</span></span>
        </Link>
        <nav>
          {Object.entries(views).map(([id, item]) => (
            <button
              key={id}
              type="button"
              aria-current={view === id ? "page" : undefined}
              className={`nav-item ${view === id ? "selected" : ""}`}
              onClick={() => {
                showView(id as View);
                setNavOpen(false);
                if (view !== id) window.history.pushState(null, "", `/admin?view=${id}`);
              }}
            >
              <item.icon size={17} /> {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="share-links">
            <span>Links for your workers</span>
            <ShareLink path={`/report/${admin.company.id}`} label="Call link" />
            <ShareLink path={`/board/${admin.company.id}`} label="Ticket board" />
          </div>
          <button
            type="button"
            className="nav-item"
            onClick={() => api("sign-out", { method: "POST" }).then(() => setAdmin(null)).catch((reason: Error) => setProblem(reason.message))}
          >
            <LogOut size={17} /> Sign out {admin.name}
          </button>
        </div>
      </aside>
      <div className="main-shell" inert={navOpen}>
        <header className="topbar">
          <div>
            <button ref={menuRef} type="button" className="nav-menu" aria-label="Open navigation" aria-expanded={navOpen} aria-controls="admin-nav" onClick={() => setNavOpen(true)}><Menu size={20} /></button>
            <strong>{admin.company.name}</strong>
          </div>
        </header>
        <main className="playground-main">
          <div className="page-heading">
            <div>
              <h1>{views[view].label}</h1>
              <p>{views[view].text}</p>
            </div>
          </div>
          {problem && <p className="board-notice" role="alert">{problem}</p>}
          <ViewBoundary key={view} name={views[view].label}>
            {view === "tickets" ? <TicketBoard /> : view === "calls" ? <SessionHistory /> : view === "machines" ? <MachineList /> : <PermissionsDashboard />}
          </ViewBoundary>
        </main>
      </div>
    </div>
  );
}
