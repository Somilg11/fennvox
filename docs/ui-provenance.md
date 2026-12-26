# UI component provenance

The interface combines the free MIT affectUI Button and Badge source with original local components informed by public design references. It does not include downloaded affectUI Pro source.

## Included source

The Button and Badge source originated from the [affectUI repository](https://github.com/flohoeller/affectui). Their notice is preserved in [frontend/licenses/affectui.txt](../frontend/licenses/affectui.txt). Local adaptations cover formatting, mount scheduling and integration with the installed React version.

Existing shadcn-style primitives, Radix Slot and Lucide are listed in [licenses.md](licenses.md). The supplied fennvox logo is retained locally. Footer stack marks reference Devicon v2.17.0 SVGs through jsDelivr; no icon package is installed for them.

## Public design references

| Component | Reference | Local behavior |
| --- | --- | --- |
| Particle voice orb | [Voice Orb](https://www.affectui.com/illustrations/voice-orb) | Original deterministic particle geometry, four visual states and analyser-driven live levels |
| Session status | [Agent Island](https://www.affectui.com/components/agent-island) | Current session state, completed tools and call controls |
| Ticket review | [Approval Card](https://www.affectui.com/components/approval-card) | Verified asset, draft review and server-guarded confirmation |
| Analytics | [Agent Overview](https://www.affectui.com/blocks/agent-overview) | Actual workspace activity, token reports, state intervals and timing observations |
| Architecture board | [Agent HQ](https://www.affectui.com/screens/agent-hq) | Structural pipeline connections, filters and stage inspection |
| State investigation | [Agent Investigation](https://www.affectui.com/screens/agent-investigation) | Implemented states, transitions and completed interval observations |
| Delivery gates | [Agents Roadmap](https://www.affectui.com/screens/agents-roadmap) | Verification gates and future scope, without invented completion dates |

The audio-contract reference, dropdown listbox, bounded record views and landing composition are implemented locally. The dropdown supports keyboard navigation and renders in a portal so surrounding cards do not clip its menu.

## Data and motion

The live workspace renders private API records and measured session state. Missing observations remain explicit. The public landing metrics use separately labeled illustrative fixtures, never production measurements. No customer endorsement or performance benchmark is claimed.

The landing orb cycles visual states without microphone capture. Its explicit live action uses the regular voice hook and browser permission flow. Decorative signal graphics and structural wire motion do not represent live traffic or audio levels.

Scroll reveals, dialogs, state transitions, expandable capability panels and icon tooltips include reduced-motion behavior. Canvas fades remain constant on hover and focus and do not cover search/filter toolbars. Compact surfaces use background contrast rather than decorative borders or focus rings.

### Static landing workspace image

The landing hero's `frontend/public/illustrations/workspace-preview.webp` is an original rendered illustration of the Fennvox voice workspace, using the approved fox mark and synthetic warehouse example (CV-04). It does not contain live session data. The source layout is `docs/design/hero-dashboard.html` (1440×840 CSS pixels, rendered at 2×). Real interactive engine and transcript controls remain in the playground. The image is not a claim that the dark workspace has switched themes.
