# Swole design system

Modelled on Apple Health: black canvas, charcoal cards with large radii, big bold type, one colour per pillar, nothing decorative.
Presentation only. This file supersedes the earlier volt/olive/amber scheme, which no longer exists anywhere in the app.

## Colour

| Role | Dark | Light |
|---|---|---|
| Page (`zinc-950`) | `#000000` | `#F2F2F7` |
| Card (`zinc-900`) | `#1C1C1E` | `#FFFFFF` |
| Raised, inputs, chips (`zinc-700`) | `#2C2C2E` | `#E5E5EA` |
| Hairline (`zinc-800`) | white 10% | black 8% |
| Primary text (`zinc-100`) | `#FFFFFF` | `#000000` |
| Secondary text (`zinc-400`) | `#98989F` | `#6C6C70` |
| Chart track (`track`) | `#48484A` | `#C7C7CC` |

Pillars (same in both schemes):

- **Train** `#FF7A1A` (`text-train`, `bg-train`)
- **Fuel** `#30D158` (`text-fuel`, `bg-fuel`)
- **Recover** `#7D7AFF` (`text-recover`, `bg-recover`)
- Links `#0A84FF` (`text-link`). Destructive `#FF453A`.

Rules:

- The **Swole Score is neutral** (white/black number). Its ring has three segments in the pillar colours.
- **Primary buttons are white** (black in light mode) with black text. Inside a pillar screen (`data-pillar` set by `PillarScope`) the action colour becomes that pillar's colour. No pillar colour ever fills a whole screen.
- A pillar colour appears only for its own data: the card label, the icon, today's bar, the active tab.
- **No warning colour.** Warnings are secondary grey text. Status badges are neutral.
- Legacy class names still work because `globals.css` remaps them: `zinc-*` are the neutrals above, `emerald-500/400` are the action/accent variables, `amber-*` are greys.

## Shape and type

- Cards 24px radius, 20px padding, no border, no shadow. Buttons 14px, inputs 12px, chips and nav pill fully round.
- Type: Archivo Variable for display and numerals (tabular), system sans for body. Sizes 12 / 14 / 17 body / 20-22 section / 28 / 34 page title / 40 hero numeral.
- Page titles are 34px bold ("Summary"). Section headings 22px bold. Card labels 17px semibold in the pillar colour.
- Icons: Lucide, stroke 1.75-2. No emoji in chrome.

## Card anatomy (`PillarCard`)

1. Header row: icon + label in the pillar colour on the left, chevron (or small grey timestamp) on the right.
2. Either one bold 22px sentence, or one 40px hero value with a small unit.
3. Optional chart under a hairline. `MiniBars`: seven bars, today in the pillar colour, others `track` grey, dotted baseline, 12px day letters, no gridlines or legend.

## Screens

- **Home is "Summary"**: title, pinned Swole Score card (ring + five category rows, visible without scrolling on a phone), pinned Train and Fuel cards, Highlights (sentence cards built only from insights the app already produces), then the existing Today log.
- Train, Fuel and Recover screens keep dense log rows (hairline-separated). Summary-level blocks on them are cards.
- Bottom nav: floating black-grey pill; the active tab takes its pillar colour (Train orange, Fuel green, others white).
- Workout player: charcoal surfaces, the active element in Train orange.

## Do / don't

- Do use a hairline between rows, never a box around every row.
- Do keep numerals in `num`/`display` so digits do not jump.
- Don't introduce a new hue, gradient, glow, or shadow.
- Don't colour text amber/yellow for warnings; use grey and a clear sentence.
- Don't use a pillar colour outside its pillar's data.

## Brand voice (Swole)

The app is **Swole** ("Get swole."). The score is the **Swole Score**; the coach defaults to **Swole Mate** (the user can rename it). Pillars stay plain: Train, Fuel, Recover.

- Short, punchy, second person. Gym vernacular is seasoning: at most one joke per screen. Numbers (loads, paces, macros) stay precise and serious.
- Streak = "Swole streak", weekly review = "This week's swole", PR = "New swole standard", empty = "No swole yet today. One session fixes that.", rest day = "Recovery is how you get swole.", onboarding = "Let's get you swole.", guest = "Browsing as a guest. Your swole won't save."
- Race-day, injury and recovery-warning contexts use the plain voice.
- Internal storage keys (`bodyiq-*`) and URLs are unchanged on purpose.

## Season plan

One plan, one phase at a time. The Season card on Train (race name and countdown, phase and "Week X of Y", timeline strip with race flags, next 7 days) replaces per-race plan cards. Phase colours live in `components/season-timeline.tsx`: base zinc-600, build train/60, peak train, taper zinc-400, race week zinc-100, recovery recover/70, maintain zinc-500. Never show a per-race phase label.
