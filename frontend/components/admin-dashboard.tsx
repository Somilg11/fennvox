"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/use-voice";
import { Building2, ClipboardList, Eye, Link2, Phone } from "lucide-react";
import { FloorHeader } from "./floor-header";
import { Button } from "./ui/affect-button";
import { FennMascot } from "./ui/fenn-mascot";
import { Workspace, type Admin } from "./workspace";

type Access = { sign_up: boolean; viewer: { email: string; password: string } | null };

function SignIn({ onSignedIn }: { onSignedIn: (admin: Admin) => void }) {
  const [wanted, setCreating] = useState(false);
  const [access, setAccess] = useState<Access | null>(null);
  // The server decides whether new companies are allowed, and refuses them otherwise.
  const creating = wanted && access?.sign_up !== false;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // The landing page links straight to creating a company.
    const timer = setTimeout(() => setCreating(window.location.hash === "#new"), 0);
    let active = true;
    // Without an answer the page still offers the normal sign-in.
    api<Access>("access").then((value) => active && setAccess(value)).catch(() => {});
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  async function enter(path: "sign-up" | "sign-in", body: unknown) {
    setBusy(true);
    setError(null);
    try {
      onSignedIn(await api<Admin>(path, { method: "POST", body }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in.");
      setBusy(false);
    }
  }
  const viewer = access?.viewer;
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
        onSubmit={(event) => {
          event.preventDefault();
          void enter(creating ? "sign-up" : "sign-in", Object.fromEntries(new FormData(event.currentTarget)));
        }}
      >
          <header className="desk-panel-head">
            <span className="desk-tile"><Building2 size={18} /></span>
            <div><h2>{creating ? "Add your company" : "Admin sign in"}</h2><p>{creating ? "Takes one minute." : "Workers do not need this."}</p></div>
          </header>
          <div className="desk-fields">
            {viewer && (
              <section className="desk-viewer" aria-labelledby="viewer-title">
                <div><strong id="viewer-title">Just looking?</strong><p>Explore a sample factory. You can open everything and change nothing.</p></div>
                <dl><div><dt>Email</dt><dd>{viewer.email}</dd></div><div><dt>Password</dt><dd>{viewer.password}</dd></div></dl>
                <Button size="lg" loading={busy} icon={<Eye size={16} />} onClick={() => void enter("sign-in", viewer)}>Explore as a viewer</Button>
              </section>
            )}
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
            <Button type="submit" size="lg" variant={viewer ? "secondary" : "primary"} loading={busy}>{creating ? "Create company" : "Sign in"}</Button>
            <Button variant="ghost" disabled={access?.sign_up === false} onClick={() => { setCreating(!creating); setError(null); }}>
              {creating ? "I already have a company" : access?.sign_up === false ? "New companies are closed here" : "Add a new company"}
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
      onCompany={(company) => setAdmin({ ...admin, name: company.admin_name ?? admin.name, company })}
      onSignOut={() => {
        api("sign-out", { method: "POST" }).then(() => setAdmin(null)).catch(() => check());
      }}
    />
  );
}
