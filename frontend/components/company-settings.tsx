"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowUpRight, Building2, Check, ClipboardList, Copy, KeyRound, Phone, PhoneCall, Shuffle, UserRound } from "lucide-react";
import { api } from "@/lib/use-voice";
import { Button } from "./ui/affect-button";

export type Company = { id: string; name: string; phone: string | null; call_link: string; board_link: string; email: string | null; admin_name: string | null };
type Page = "call_link" | "board_link";
const PAGES = {
  call_link: { path: "/report/", title: "Call link", text: "Workers open this to report a problem.", icon: PhoneCall },
  board_link: { path: "/board/", title: "Ticket board link", text: "Everyone opens this to follow the repairs.", icon: ClipboardList },
} as const;
const message = (reason: unknown) => (reason instanceof Error ? reason.message : "Nothing was changed.");

/** One setting per card, each saved on its own, so a mistake never blocks the others. */
function Setting({ icon, title, text, action = "Save", disabled, onSave, children, extra }: {
  icon: ReactNode; title: string; text: string; action?: string; disabled: boolean;
  onSave: (form: FormData) => Promise<unknown>; children: ReactNode; extra?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="desk-panel desk-setting"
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
      <header className="desk-panel-head"><span className="desk-tile">{icon}</span><div><h2>{title}</h2><p>{text}</p></div></header>
      <div className="desk-fields">
        {children}
        {result && !result.ok && <p className="desk-notice" role="alert">{result.text}</p>}
        <div className="desk-actions">
          <Button type="submit" loading={busy} disabled={disabled}>{action}</Button>
          {extra}
          {result?.ok && <span className="desk-ok" role="status"><Check size={15} /> {result.text}</span>}
        </div>
      </div>
    </form>
  );
}
function LinkSetting({ page, company, onChange }: { page: Page; company: Company; onChange: (values: Partial<Company>) => Promise<void> }) {
  const { path, title, text, icon: Icon } = PAGES[page];
  const [value, setValue] = useState(company[page]);
  const [copied, setCopied] = useState(false);
  const changed = value !== company[page];
  return (
    <Setting
      icon={<Icon size={18} />}
      title={title}
      text={text}
      action="Save new link"
      disabled={!changed}
      onSave={() => onChange({ [page]: value })}
      extra={
        <>
          <Button variant="secondary" icon={copied ? <Check size={15} /> : <Copy size={15} />} onClick={async () => {
            await navigator.clipboard.writeText(window.location.origin + path + company[page]);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}>{copied ? "Copied" : "Copy"}</Button>
          <Link className="floor-link" href={path + company[page]} target="_blank">Open <ArrowUpRight size={14} /></Link>
        </>
      }
    >
      <label>Address
        <span className="desk-address">
          <i>{path}</i>
          <input name={page} value={value} required minLength={6} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, numbers and single dashes, at least 6" autoCapitalize="none" spellCheck={false} onChange={(event) => setValue(event.target.value.toLowerCase().replace(/[\s_]+/g, "-"))} />
          <button type="button" aria-label="Make a random address" title="Make a random address" onClick={() => {
            const words = company.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30).replace(/-$/, "") || "company";
            const random = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => byte.toString(16).padStart(2, "0")).join("");
            setValue(`${words}-${random}`);
          }}><Shuffle size={16} /></button>
        </span>
        <small>{changed ? "The old link stops working when you save. Share the new one with everyone." : "Anyone with this link can open the page. An address that is hard to guess keeps strangers out."}</small>
      </label>
    </Setting>
  );
}
export function CompanySettings({ company, onCompany }: { company: Company; onCompany: (company: Company) => void }) {
  const [name, setName] = useState(company.name);
  const [phone, setPhone] = useState(company.phone ?? "");
  const change = async (body: Partial<Company>) => onCompany(await api<Company>("company", { method: "PATCH", body }));
  return (
    <div className="desk desk-settings">
      <LinkSetting key={company.call_link} page="call_link" company={company} onChange={change} />
      <LinkSetting key={`board-${company.board_link}`} page="board_link" company={company} onChange={change} />
      <Setting
        icon={<Phone size={18} />}
        title="Helpline number"
        text="Shown on the call page and the board."
        disabled={phone.trim() === (company.phone ?? "")}
        onSave={async () => {
          const digits = phone.replace(/[\s().-]/g, "");
          if (digits && !/^\+?[0-9]{3,15}$/.test(digits)) throw new Error("Enter 3 to 15 digits, with an optional + at the start.");
          await change({ phone: digits });
          setPhone(digits);
        }}
      >
        <label>Phone number
          <input name="phone" type="tel" value={phone} maxLength={24} placeholder="+91 98765 43210" onChange={(event) => setPhone(event.target.value)} />
          <small>For now it rings your own phone. Fennvox does not answer phone calls yet. Leave it empty to hide it.</small>
        </label>
      </Setting>
      <Setting icon={<Building2 size={18} />} title="Company name" text="Shown on your call page and board." disabled={name.trim() === company.name} onSave={() => change({ name: name.trim() })}>
        <label>Name
          <input name="name" value={name} required minLength={2} maxLength={60} onChange={(event) => setName(event.target.value)} />
        </label>
      </Setting>
      <AccountSetting company={company} onChange={change} />
      <PasswordSetting />
    </div>
  );
}
function AccountSetting({ company, onChange }: { company: Company; onChange: (values: Partial<Company>) => Promise<void> }) {
  const [name, setName] = useState(company.admin_name ?? "");
  const [email, setEmail] = useState(company.email ?? "");
  return (
    <Setting
      icon={<UserRound size={18} />}
      title="Your account"
      text={company.email ? "You sign in with this email." : "Add an email. Until then you sign in with the company name."}
      disabled={name.trim() === (company.admin_name ?? "") && email.trim().toLowerCase() === (company.email ?? "")}
      onSave={() => onChange({ admin_name: name.trim(), email: email.trim() })}
    >
      <label>Your name <small>Shown on tickets you finish.</small>
        <input name="admin_name" autoComplete="name" value={name} required maxLength={60} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>Email
        <input name="email" type="email" autoComplete="username" value={email} required maxLength={254} onChange={(event) => setEmail(event.target.value)} />
      </label>
    </Setting>
  );
}
function PasswordSetting() {
  const [version, setVersion] = useState(0);
  return (
    <Setting
      icon={<KeyRound size={18} />}
      title="Password"
      text="Signs out every other browser."
      action="Change password"
      disabled={false}
      onSave={async (form) => {
        await api("company/password", { method: "POST", body: Object.fromEntries(form) });
        setVersion(version + 1);
      }}
    >
      <label key={`current-${version}`}>Current password
        <input name="current" type="password" autoComplete="current-password" required maxLength={200} />
      </label>
      <label key={`new-${version}`}>New password <small>At least 8 characters.</small>
        <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={200} />
      </label>
    </Setting>
  );
}
