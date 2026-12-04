# Body IQ design rules

Concept: **an athlete's training log meets a performance lab.** A coach's clipboard and a timing board: precise, physical, a little industrial. The Body IQ score, loads, times and macros are the heroes, set in big confident numerals. Everything else is quiet and structured. If a choice doesn't serve that, don't make it.

Presentation only. These rules never change behaviour, data or routes.

## Colour

All colour comes from tokens in `src/app/globals.css`. Components keep using the Tailwind names (`zinc-*`, `emerald-*`); the theme maps them, so **do not hard-code hex values in components**.

| Role | Dark | Light | Used for |
| --- | --- | --- | --- |
| Base (`zinc-950`) | `#101214` | `#FAFAF7` | page background |
| Raised (`zinc-900`) | `#16191C` | `#F1F1EC` | inputs, the rare card |
| Hairline (`zinc-800`) | `#23272B` | `#E2E2DA` | dividers and borders (about 8% contrast, 1px) |
| Text strong (`zinc-100`) | `#ECEEF0` | `#1A1A17` | primary text |
| Text quiet (`zinc-400`/`500`) | `#9AA1A9` / `#7A828B` | `#5A5A53` / `#77776F` | secondary text, captions |
| **Volt** (`emerald-500`) | `#C6F135` | `#C6F135` | the one action colour: primary buttons, the score ring, selected state fills |
| Volt as text (`emerald-400`) | `#C6F135` | `#566F00` | links and accents on text |
| Ink (`text-ink`) | `#101214` | `#101214` | text on volt. Never light text on volt |
| Signal orange | `#FF5A1F` | `#FF5A1F` | endurance data only (pace, run/bike/swim load). Sparingly |
| Error (`red-*`) | muted red | muted red | errors only |
| Warning (`amber-*`) | muted amber | muted amber | warnings only |

Never: gradients, gradient text, glows, coloured shadows, purple or violet anything.
Badges and tags use neutral `zinc` fills and hairlines. They never use volt.

## Type

- **Display and numerals: Archivo** (variable, self-hosted). Tabular figures (`tabular-nums`), tight tracking (`-0.02em`). Used for the score, weights, reps, times, paces, macro totals and headings.
- **Body and UI text: the system sans** (`system-ui`). Countdown timers may use the mono face.
- Scale (px): display 40 and 32, heading 24 and 20, body 16 and 14, caption 12. Nothing else. The Tailwind sizes are mapped to it in `globals.css` (`text-lg` is 16, `text-3xl` is 32, `text-4xl` and up are 40).
- One exception: the workout timers (rest, paused, block) are 72px in the mono face so they read from across a gym.
- Hierarchy comes from size and weight, not colour. Captions are 12px, uppercase tracking only for tiny labels.
- Copy is plain and specific: "This week", not "Your fitness journey". No exclamation marks, no marketing voice.

## Space

Everything sits on 4, 8, 12, 16, 24, 32, 48. Related things are closer than unrelated sections (8 inside a group, 24 to 32 between sections). Use hairline rules and whitespace to separate; use a bordered card only when the content is truly one unit (a single logged meal, a dialog, the score).

## Shape

- Radius: **10px** cards and sheets, **8px** controls (buttons, inputs), **full** chips and round buttons. `rounded-2xl` and `rounded-3xl` map to 10px, `rounded-xl` and `rounded-lg` to 8px.
- Shadows: none. Elevation is a hairline border. Floating things (bottom nav, coach button, toasts) get a hairline and an opaque fill. The floating nav is a full-round pill.
- Progress bars and rings: flat fills, no gradients.

## Icons and symbols

Lucide only, stroke width 1.75, 20px in nav and buttons, 16px inline. No emoji in labels, buttons, headings or empty states. (The coach avatar is the one exception: the user picks it.)

## Components

- Primary button: volt fill, ink text, flat, 8px radius. Secondary: hairline outline, no fill.
- Inputs: raised fill, hairline border, volt border on focus.
- Bottom nav: a floating pill, inset 16px from the screen edges and clear of the home indicator (`max(16px, safe-area)`), opaque fill, hairline border, no shadow. The active tab is a raised pill with volt text.
- Dashboard, Train, Fuel, Recover read as a logbook: hairline rows, label left, numeral right.
- Empty states: one plain sentence and one action. Error and loading states use the same type and colours.

## Do / don't

Do: big numerals, hairlines, whitespace, left-aligned text, one action colour, both light and dark.
Don't: glow, gradient, shadow, emoji, stacked identical cards, volt on badges, hard-coded colours, new radii or off-scale spacing.
