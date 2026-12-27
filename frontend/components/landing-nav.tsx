"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";

const links = [
  { id: "how-it-works", label: "How it works" },
  { id: "use-cases", label: "Use cases" },
  { id: "features", label: "Features" },
  { id: "trust", label: "Limits" },
  { id: "questions", label: "Questions" },
];

/** Sticky navigation that marks the section currently under the header. */
export function LandingNav() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("");
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.id;
          if (entry.isIntersecting) setActive(id);
          else setActive((current) => (current === id ? "" : current));
        }
      },
      // A thin line below the header, so only one section can match.
      { rootMargin: "-30% 0px -69% 0px" },
    );
    for (const { id } of links) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, []);
  const items = links.map(({ id, label }) => (
    <a
      key={id}
      href={`#${id}`}
      aria-current={active === id ? "location" : undefined}
      onClick={() => setOpen(false)}
    >
      {label}
    </a>
  ));
  return (
    <header className="fennvox-site-nav">
      <div className="product-header">
        <Link href="/" className="product-brand" aria-label="fennvox home">
          <Image src="/brand/fennvox-mark.png" unoptimized alt="" width={36} height={36} priority />
          <span>fennvox<span>.</span></span>
        </Link>
        <nav className="landing-quick-nav" aria-label="Landing navigation">{items}</nav>
        <Link className="landing-ink-button filled nav-playground" href="/playground">
          Open playground <ArrowRight size={15} />
        </Link>
        <button
          className="landing-mobile-toggle"
          type="button"
          aria-expanded={open}
          aria-controls="landing-mobile-nav"
          aria-label={open ? "Close navigation" : "Open navigation"}
          onClick={() => setOpen((value) => !value)}
          onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
        >
          <Menu className="mobile-menu-icon" size={25} />
          <X className="mobile-close-icon" size={25} />
        </button>
      </div>
      <nav
        id="landing-mobile-nav"
        aria-label="Mobile navigation"
        className="landing-mobile-nav"
        data-open={open}
        inert={!open || undefined}
        aria-hidden={!open}
        onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
      >
        <div className="landing-mobile-nav-inner">
          <div className="landing-mobile-nav-menu">
            {items}
            <Link className="landing-ink-button filled" href="/playground" onClick={() => setOpen(false)}>
              Open playground <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </nav>
    </header>
  );
}
