import Image from "next/image";

export const MASCOT_STATES = ["ready", "searching", "no-results", "working", "success", "offline", "loading", "saved", "alert", "locked", "update", "welcome"] as const;
export type MascotExpression = (typeof MASCOT_STATES)[number];

/** Exact supplied monochrome emblems, cropped and bundled individually. */
export function FennMascot({size = 72, expression = "ready"}: {size?: number; expression?: MascotExpression}) {
  return <span className="fenn-mascot" style={{width:size,height:size}} aria-hidden="true">
    <Image src={`/mascots/${expression}.png`} width={size} height={size} alt="" unoptimized/>
  </span>;
}


/** The generated ink mascot resting on a real UI edge, without a badge. */
export function MascotPeek({expression = "welcome", side = "right", delay = 0.7}: {
  expression?: MascotExpression;
  side?: "left" | "right";
  delay?: number;
}) {
  const art = expression === "searching" || expression === "locked" ? "ears" : "resting";
  return <span className="mascot-perch" data-side={side} data-art={art} aria-hidden="true">
    <span className="mascot-perch-motion" style={{animationDelay:`${delay}s`}}>
      <Image src="/illustrations/mascot-peek-ink.webp" alt="" width={480} height={411} unoptimized/>
    </span>
  </span>;
}
