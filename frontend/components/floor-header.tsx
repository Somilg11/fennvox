import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

/** Black bar shared by the pages that need no sign-in. */
export function FloorHeader({ link }: { link?: { href: string; label: string; icon?: ReactNode } }) {
  return (
    <header className="floor-header">
      <Link href="/" aria-label="Fennvox home">
        <Image src="/brand/fennvox-mark.png" alt="" width={30} height={30} unoptimized priority />
        <span>fennvox<i>.</i></span>
      </Link>
      {link && <Link className="floor-link" href={link.href}>{link.icon}{link.label}</Link>}
    </header>
  );
}
