import Image from "next/image";

export type EditorialScene = "engine" | "use-cases" | "metrics" | "features";

/** Original raster illustrations physically sit behind the real UI panels.
 * They never cover text, interactive controls or functional previews. */
export function EditorialBackdrop({scene}: {scene: EditorialScene}) {
  return <div className={`editorial-backdrop editorial-backdrop-${scene}`} aria-hidden="true">
    <Image src={`/illustrations/landing/${scene}.webp`} alt="" width={3040} height={scene==="use-cases"?840:1014} sizes="(max-width: 760px) 150vw, 1400px"/>
  </div>;
}

/** The landing page's coloured fennec resting on a button or panel edge. */
export function FennecPeek({ delay = 0.7 }: { delay?: number }) {
  return <span className="mascot-perch" data-side="right" data-art="resting" aria-hidden="true">
    <span className="mascot-perch-motion" style={{animationDelay:`${delay}s`}}>
      <Image src="/illustrations/landing/peek.webp" alt="" width={480} height={411} unoptimized/>
    </span>
  </span>;
}

export function CableFox() {
  return <div className="editorial-cable-fox" aria-hidden="true">
    <Image src="/illustrations/landing/cable.webp" alt="" width={600} height={956} unoptimized/>
  </div>;
}
