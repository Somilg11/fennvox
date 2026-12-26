# Fennvox mascot bundle

The 12 circular PNG emblems in `frontend/public/mascots/` are extracted from the provided black-and-white mascot reference sheets. Each is 384 × 384 with a transparent outer edge, suitable for the UI or documentation. The separate mark, icon and Apple icon are in `frontend/public/brand/`.

| File | Use |
| --- | --- |
| ready.png | Idle or ready workspace |
| welcome.png | Initial conversation, new agent and welcoming empty state |
| searching.png | Select or inspect a record |
| no-results.png | Empty search, no records or no tool output |
| working.png | Generation, reasoning and pending actions |
| loading.png | Initial fetch/skeleton |
| success.png | Completed confirmed operation |
| saved.png | Saved agent or policy |
| offline.png | Unavailable backend |
| alert.png | Error or destructive-action warning |
| locked.png | Confirmation required or limited actions |
| update.png | Stale records / refresh needed |

Render through `FennMascot` with an explicit expression. Use a text label beside the mascot; do not communicate critical status through illustrations alone. Keep the application’s existing amber and status colors, with white primary buttons.

The shared `MascotPeek` component uses an original generated transparent fennec illustration, `frontend/public/illustrations/mascot-peek-ink.webp`, perched on actual control edges. It is non-interactive, has no layout shift, and respects reduced-motion settings.

The navigation logo and favicon use the transparent fox silhouette, not a circular emblem. The previously supplied state emblems remain available for empty states.

The light marketing page includes five original raster illustrations produced with the image generation model: `frontline-hero-ink.webp`, `verified-cta-ink.webp`, `frontline-panorama-ink.webp`, `local-engine-ink.webp`, and `mascot-peek-ink.webp`. They are optimized transparent WebP assets. The product previews are genuine Fennvox UI with explicitly labelled illustrative sample data. No reference-site artwork is embedded. The dark workspace and semantic amber/status colors remain unchanged.

**Character identity:** Reference-locked monochrome illustrated white fox, using the actual supplied mascot image sheets as image-generation inputs. Preserve its modest pointed ears, black outline, cheek tufts, crescent eyes, short muzzle, smile, white fur, compact body and simple bushy tail; change activity and props, never anatomy or facial style. The rejected realistic orange-accented character artwork is retired. UI colors remain independent from mascot coloring.

The editorial use-case, engine, metrics and feature sections use separate original generated architectural comic-strip backgrounds (`*-backdrop.webp`) framing their foreground UI panels. The cable-hanging fox (`cable-fox.webp`) uses the actual supplied mascot reference images as generation inputs and hangs from a panel edge.
