"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/use-voice";
import { Building2, ClipboardList, Link2, Phone } from "lucide-react";
import { FloorHeader } from "./floor-header";
import { Button } from "./ui/affect-button";
import { FennMascot } from "./ui/fenn-mascot";
import { Workspace, type Admin } from "./workspace";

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
    <div className="floor">
      <FloorHeader />
      <main className="desk-gate">
        <section className="desk-gate-intro">
          <FennMascot size={84} expression={creating ? "welcome" : "locked"} />
          <h1>{creating ? "Set up your voice helpdesk" : "Welcome back"}</h1>
          <p>{creating ? "One account for the company. Your workers need no account." : "Sign in to fix tickets, read calls and manage machines."}</p>
          <ul>
            <li><span className="desk-tile"><Link2 size={17} /></span><div><strong>One call link</strong><p>Everyone in the company opens the same link.</p></div></li>
            <li><span className="desk-tile"><Phone size={17} /></span><div><strong>They talk, it listens</strong><p>Hindi, English or both, on any phone.</p></div></li>
            <li><span className="desk-tile"><ClipboardList size={17} /></span><div><strong>One ticket board</strong><p>Everyone sees it. Only admins mark tickets done.</p></div></li>
          </ul>
        </section>
        <form
          key={String(creating)}
          className="desk-panel"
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
          <header className="desk-panel-head">
            <span className="desk-tile"><Building2 size={18} /></span>
            <div><h2>{creating ? "Add your company" : "Admin sign in"}</h2><p>{creating ? "Takes one minute." : "Workers do not need this."}</p></div>
          </header>
          <div className="desk-fields">
            {creating && (
              <>
                <label>Company name
                  <input name="company" autoComplete="organization" required minLength={2} maxLength={60} />
                </label>
                <label>Your name <small>Shown on tickets you finish.</small>
                  <input name="name" autoComplete="name" required maxLength={60} />
                </label>
              </>
            )}
            {/* Not type="email" when signing in: an older company without an email enters its name. */}
            <label>Email
              <input name="email" type={creating ? "email" : "text"} inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={254} />
            </label>
            <label>Password {creating && <small>At least 8 characters. It cannot be recovered yet, so keep it safe.</small>}
              <input name="password" type="password" autoComplete={creating ? "new-password" : "current-password"} required minLength={creating ? 8 : 1} maxLength={200} />
            </label>
            {error && <p className="desk-notice" role="alert">{error}</p>}
            <Button type="submit" size="lg" loading={busy}>{creating ? "Create company" : "Sign in"}</Button>
            <Button variant="ghost" onClick={() => { setCreating(!creating); setError(null); }}>
              {creating ? "I already have a company" : "Add a new company"}
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}

export function AdminDashboard() {
  const [admin, setAdmin] = useState<Admin | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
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
  if (admin === undefined)
    return (
      <div className="floor">
        <main className="desk-empty desk-center" role={problem ? "alert" : "status"}>
          <FennMascot size={84} expression={problem ? "offline" : "loading"} />
          <strong>{problem ? "Cannot open the workspace" : "Loading…"}</strong>
          {problem && <p>{problem}</p>}
          {problem && <Button variant="secondary" onClick={check}>Try again</Button>}
        </main>
      </div>
    );
  if (admin === null) return <SignIn onSignedIn={setAdmin} />;
  return (
    <Workspace
      admin={admin}
      onCompany={(company) => setAdmin({ name: company.admin_name ?? admin.name, company })}
      onSignOut={() => {
        api("sign-out", { method: "POST" }).then(() => setAdmin(null)).catch(() => check());
      }}
    />
  );
}
