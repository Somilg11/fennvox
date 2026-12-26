import Image from "next/image";

export type EditorialScene = "engine" | "use-cases" | "metrics" | "features";

/** Original raster illustrations physically sit behind the real UI panels.
 * They never cover text, interactive controls or functional previews. */
export function EditorialBackdrop({scene}: {scene: EditorialScene}) {
  return <div className={`editorial-backdrop editorial-backdrop-${scene}`} aria-hidden="true">
    <Image src={`/illustrations/${scene}-backdrop.webp`} alt="" width={1900} height={scene==="use-cases"?525:633} unoptimized/>
  </div>;
}

export function CableFox() {
  return <div className="editorial-cable-fox" aria-hidden="true">
    <Image src="/illustrations/cable-fox.webp" alt="" width={300} height={478} unoptimized/>
  </div>;
}
