import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "./floor-theme";

/** Black bar shared by the pages that need no sign-in. */
export function FloorHeader({ link, light, dark }: { link?: { href: string; label: string; icon?: ReactNode }; light?: string; dark?: string }) {
  return (
    <header className="floor-header">
      <Link href="/" aria-label="Fennvox home">
        <Image src="/brand/fennvox-mark.png" alt="" width={30} height={30} unoptimized priority />
        <span>fennvox<i>.</i></span>
      </Link>
      <div className="floor-tools">
        <ThemeToggle light={light} dark={dark} />
        {link && <Link className="floor-link" href={link.href}>{link.icon}{link.label}</Link>}
      </div>
    </header>
  );
}
