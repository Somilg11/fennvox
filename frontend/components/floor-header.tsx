import Image from "next/image";
import Link from "next/link";

/** Black bar shared by the two public pages. */
export function FloorHeader({ link }: { link?: { href: string; label: string } }) {
  return (
    <header className="floor-header">
      <Link href="/" aria-label="Fennvox home">
        <Image src="/brand/fennvox-mark.png" alt="" width={34} height={34} unoptimized priority />
        <span>fennvox<i>.</i></span>
      </Link>
      {link && <Link className="ink-button" href={link.href}>{link.label}</Link>}
    </header>
  );
}
