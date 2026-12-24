import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
export function LandingTeaser({
  id,
  kind,
  number,
  title,
  description,
  href,
  children,
  hint,
  passive = true,
}: {
  id: string;
  kind: string;
  number: string;
  title: string;
  description: string;
  href: string;
  children: ReactNode;
  hint?: string;
  passive?: boolean;
}) {
  return (
    <div id={id} className={`teaser-placement teaser-placement-${kind}`}>
      <div className="teaser-reveal" data-reveal>
        <article
          className={`landing-teaser teaser-${kind}`}
          data-passive={passive}
        >
          <header>
            <span>{number}</span>
            <div>
              <h3>{title}</h3>
            </div>
            <Link className="teaser-open" href={href}>
              Open playground <ArrowUpRight size={13} />
            </Link>
          </header>
          <div className="teaser-preview">
            <div
              className="teaser-source operations-view"
              inert={passive || undefined}
              aria-hidden={passive || undefined}
            >
              {children}
            </div>
          </div>
          <footer className="teaser-caption">
            {passive && <h3>{title}</h3>}
            <p>{description}</p>
            {hint && <small>{hint}</small>}
          </footer>
        </article>
      </div>
    </div>
  );
}
