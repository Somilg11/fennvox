"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowUpRight, Check, Copy, Pencil, Shuffle } from "lucide-react";
import { api } from "@/lib/use-voice";
import { useReadOnly } from "./read-only";
import { Button } from "./ui/affect-button";

export type Company = { id: string; name: string; phone: string | null; call_link: string; board_link: string; email: string | null; admin_name: string | null };
type Page = "call_link" | "board_link";
const PAGES = {
  call_link: { path: "/report/", title: "Call link", text: "For workers, to report a problem." },
  board_link: { path: "/board/", title: "Ticket board", text: "For everyone, to follow the repairs." },
} as const;
const message = (reason: unknown) => (reason instanceof Error ? reason.message : "Nothing was changed.");

function Group({ title, text, guide, children }: { title: string; text: string; guide?: string; children: ReactNode }) {
  return (
    <section className="settings-group" data-guide={guide}>
      <header><h2>{title}</h2><p>{text}</p></header>
      <div className="settings-rows">{children}</div>
    </section>
  );
}
/** Saves its own fields only. The buttons stay hidden until something was changed. */
function SettingForm({ changed, action = "Save changes", onSave, onReset, children }: {
  changed: boolean; action?: string; onSave: (form: FormData) => Promise<unknown>; onReset: () => void; children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="settings-form"
      onChange={() => setResult(null)}
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        setBusy(true);
        try {
          await onSave(new FormData(form));
          setResult({ ok: true, text: "Saved" });
        } catch (reason) {
          setResult({ ok: false, text: message(reason) });
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {(changed || result) && (
        <footer className="settings-save">
          {result && <span className={result.ok ? "desk-ok" : "settings-error"} role={result.ok ? "status" : "alert"}>{result.ok && <Check size={14} />}{result.text}</span>}
          {changed && <>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setResult(null); onReset(); }}>Cancel</Button>
            <Button size="sm" type="submit" loading={busy}>{action}</Button>
          </>}
        </footer>
      )}
    </form>
  );
}
function LinkSetting({ page, company, onChange }: { page: Page; company: Company; onChange: (values: Partial<Company>) => Promise<void> }) {
  const { path, title, text } = PAGES[page];
  const [value, setValue] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const readOnly = useReadOnly();
  const editing = value !== null;
  return (
    <SettingForm
      changed={editing}
      action="Save new link"
      onReset={() => setValue(null)}
      onSave={async () => {
        if (value !== company[page]) await onChange({ [page]: value ?? "" });
        setValue(null);
      }}
    >
      <div className="settings-row">
        <div className="settings-label"><strong id={`${page}-title`}>{title}</strong><small>{text}</small></div>
        {editing ? (
          <div className="settings-control">
            <span className="desk-address">
              <i>{path}</i>
              <input autoFocus aria-labelledby={`${page}-title`} name={page} value={value} required minLength={6} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, numbers and single dashes, at least 6" autoCapitalize="none" spellCheck={false} onChange={(event) => setValue(event.target.value.toLowerCase().replace(/[\s_]+/g, "-"))} />
              <button type="button" aria-label="Make a random address" title="Make a random address" onClick={() => {
                const words = company.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30).replace(/-$/, "") || "company";
                const random = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => byte.toString(16).padStart(2, "0")).join("");
                setValue(`${words}-${random}`);
              }}><Shuffle size={15} /></button>
            </span>
            <small>The old link stops working when you save. Pick an address that is hard to guess: anyone who has it can open the page.</small>
          </div>
        ) : (
          <div className="settings-control settings-link">
            <code>{path}{company[page]}</code>
            <span>
              <Button size="sm" variant="ghost" aria-label={`Copy: ${title}`} icon={copied ? <Check size={14} /> : <Copy size={14} />} onClick={async () => {
                await navigator.clipboard.writeText(window.location.origin + path + company[page]);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}>{copied ? "Copied" : "Copy"}</Button>
              <Link href={path + company[page]} target="_blank" aria-label={`Open: ${title}`}><ArrowUpRight size={14} />Open</Link>
              {!readOnly && <Button size="sm" variant="ghost" aria-label={`Change: ${title}`} icon={<Pencil size={13} />} onClick={() => setValue(company[page])}>Change</Button>}
            </span>
          </div>
        )}
      </div>
    </SettingForm>
  );
}
function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="settings-row">
      <span className="settings-label"><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
      <span className="settings-control">{children}</span>
    </label>
  );
}
export function CompanySettings({ company, onCompany }: { company: Company; onCompany: (company: Company) => void }) {
  const readOnly = useReadOnly();
  const change = async (body: Partial<Company>) => onCompany(await api<Company>("company", { method: "PATCH", body }));
  return (
    <div className="settings">
      <Group title="Links" text="Share these with your team. Nobody needs a login to open them." guide="links">
        <LinkSetting page="call_link" company={company} onChange={change} />
        <LinkSetting page="board_link" company={company} onChange={change} />
      </Group>
      <Group title="Company" text="Shown on your call page and ticket board.">
        <fieldset disabled={readOnly} className="settings-lock"><CompanyForm company={company} onChange={change} /></fieldset>
      </Group>
      {!readOnly && <Group title="Your account" text={company.email ? "You sign in with this email." : "Add an email. Until then you sign in with the company name."}>
        <AccountForm company={company} onChange={change} />
        <PasswordForm />
      </Group>}
    </div>
  );
}
type FormProps = { company: Company; onChange: (values: Partial<Company>) => Promise<void> };
function CompanyForm({ company, onChange }: FormProps) {
  const [name, setName] = useState(company.name);
  const [phone, setPhone] = useState(company.phone ?? "");
  return (
    <SettingForm
      changed={name.trim() !== company.name || phone.trim() !== (company.phone ?? "")}
      onReset={() => { setName(company.name); setPhone(company.phone ?? ""); }}
      onSave={async () => {
        const digits = phone.replace(/[\s().-]/g, "");
        if (digits && !/^\+?[0-9]{3,15}$/.test(digits)) throw new Error("Enter 3 to 15 digits, with an optional + at the start.");
        await onChange({ name: name.trim(), phone: digits });
        setName(name.trim());
        setPhone(digits);
      }}
    >
      <Field label="Name"><input name="name" value={name} required minLength={2} maxLength={60} onChange={(event) => setName(event.target.value)} /></Field>
      <Field label="Helpline number" hint="Optional. Rings your own phone; fennvox does not answer phone calls yet.">
        <input name="phone" type="tel" value={phone} maxLength={24} placeholder="+91 98765 43210" onChange={(event) => setPhone(event.target.value)} />
      </Field>
    </SettingForm>
  );
}
function AccountForm({ company, onChange }: FormProps) {
  const [name, setName] = useState(company.admin_name ?? "");
  const [email, setEmail] = useState(company.email ?? "");
  return (
    <SettingForm
      changed={name.trim() !== (company.admin_name ?? "") || email.trim().toLowerCase() !== (company.email ?? "")}
      onReset={() => { setName(company.admin_name ?? ""); setEmail(company.email ?? ""); }}
      onSave={async () => {
        await onChange({ admin_name: name.trim(), email: email.trim() });
        setName(name.trim());
        setEmail(email.trim().toLowerCase());
      }}
    >
      <Field label="Your name" hint="Shown on tickets you finish."><input name="admin_name" autoComplete="name" value={name} required maxLength={60} onChange={(event) => setName(event.target.value)} /></Field>
      <Field label="Email"><input name="email" type="email" autoComplete="username" value={email} required maxLength={254} onChange={(event) => setEmail(event.target.value)} /></Field>
    </SettingForm>
  );
}
function PasswordForm() {
  const [editing, setEditing] = useState(false);
  return (
    <SettingForm
      changed={editing}
      action="Change password"
      onReset={() => setEditing(false)}
      onSave={async (form) => {
        await api("company/password", { method: "POST", body: Object.fromEntries(form) });
        setEditing(false);
      }}
    >
      {editing ? <>
        <Field label="Current password"><input autoFocus name="current" type="password" autoComplete="current-password" required maxLength={200} /></Field>
        <Field label="New password" hint="At least 8 characters."><input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={200} /></Field>
      </> : (
        <div className="settings-row">
          <div className="settings-label"><strong>Password</strong><small>Changing it signs out every other browser.</small></div>
          <div className="settings-control settings-link"><span><Button size="sm" variant="ghost" aria-label="Change password" icon={<Pencil size={13} />} onClick={() => setEditing(true)}>Change</Button></span></div>
        </div>
      )}
    </SettingForm>
  );
}
