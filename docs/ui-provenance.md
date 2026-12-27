# UI component provenance

The interface combines the free MIT affectUI Button and Badge source with original local components informed by public design references. It does not include downloaded affectUI Pro source.

## Included source

The Button and Badge source originated from the [affectUI repository](https://github.com/flohoeller/affectui). Their notice is preserved in [frontend/licenses/affectui.txt](../frontend/licenses/affectui.txt). Local adaptations cover formatting, mount scheduling and integration with the installed React version.

Existing shadcn-style primitives, Radix Slot and Lucide are listed in [licenses.md](licenses.md). The supplied fennvox logo is retained locally. Footer stack marks reference Devicon v2.17.0 SVGs through jsDelivr; no icon package is installed for them.

The ticket board, machines, settings, sign-in and call page reuse the workspace's own panels, buttons, badges, orb and side sheet.

## Public design references

| Component | Reference | Local behavior |
| --- | --- | --- |
| Particle voice orb | [Voice Orb](https://www.affectui.com/illustrations/voice-orb) | Original deterministic particle geometry, four visual states and analyser-driven live levels |
| Session status | [Agent Island](https://www.affectui.com/components/agent-island) | Current session state, completed tools and call controls |
| Ticket review | [Approval Card](https://www.affectui.com/components/approval-card) | Verified asset, draft review and server-guarded confirmation |

The dropdown listbox, bounded record views and landing composition are implemented locally. The dropdown supports keyboard navigation and renders in a portal so surrounding cards do not clip its menu.

## Data and motion

The live workspace renders private API records and measured session state. Missing observations remain explicit. The public landing metrics use separately labeled illustrative fixtures, never production measurements. No customer endorsement or performance benchmark is claimed.

The landing orb cycles visual states without microphone capture. Decorative signal graphics and structural wire motion do not represent live traffic or audio levels.

Scroll reveals, dialogs, state transitions, expandable capability panels and icon tooltips include reduced-motion behavior. Canvas fades remain constant on hover and focus and do not cover search/filter toolbars. Compact surfaces use background contrast rather than decorative borders or focus rings.

### Landing product images

`frontend/public/illustrations/app-light-board-and-call.webp`, `app-light-open-tickets.webp` and `app-light-confirm.webp` are made from screenshots of the current ticket board and call page in light mode, with invented example tickets and a simulated call. `product-preview-light.webp`, `screen-board-light.webp` and `screen-draft-light.webp` are light illustrations from an earlier version of those pages and are no longer used. The pictures contain no recorded data.
