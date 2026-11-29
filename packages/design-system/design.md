# Design system

One accent on quiet neutrals. Color carries meaning; position and weight carry hierarchy.

- **Surfaces.** `background` is the page, `card` a raised panel, `popover` anything floating. `muted` and
  `secondary` are quiet fills, `accent` the hover and selection fill.
- **Text.** `foreground` by default, `muted-foreground` for what matters less. Every `x-foreground` is
  the text color on `x`, and each pair meets WCAG AA in both themes.
- **Edges.** `border` divides and may be faint. `input` is the edge of a control (a field, a checkbox, an
  outlined button): it and the focus `ring` stand at least 3:1 off `background` and `card` in both
  themes (WCAG 1.4.11).
- **Meaning.** `primary` is the one accent: the main action, links, the focus `ring`. `destructive`,
  `ok`, `warn` and `info` are states, never decoration.
- **Shape.** One `radius`; `rounded-sm`, `-md`, `-lg` and `-xl` derive from it. Three shadows, by elevation.
- **Motion.** `fast` for hover and press, `base` for most changes, `slow` for entering and leaving.
- **Dark.** Follows the system; a `.dark` or `.light` class on an ancestor overrides it.

Name a value by its token (`bg-primary`, `var(--primary)`), never by its value. Where a literal color
is unavoidable, such as a chart series or third-party markup, say why on the line above:
`// eslint-disable-next-line design-system/no-literal-colors -- chart series`.

Sonnely's ordinary surfaces use the semantic roles directly: `secondary` is the raised quiet fill,
`accent` the selected or hover fill, and `popover` the solid floating surface. Visual-effect-only
custom properties are scoped to the shell and derive from those roles: `--effect-rim`,
`--effect-shadow`, `--effect-haze` and `--workspace-scene-tint`. They carry atmosphere for artwork,
glass and elevation; they are not semantic colors and never replace `background`, `foreground`,
`card`, `border`, `primary` or the state roles in ordinary UI.

## Changing it

`tokens.json` is the source; the CSS in `generated/` and the table below are built from it. Nothing reads
this prose into tokens. To change the design, describe it, and have the change written as a list in a file:

```json
[{ "path": "color.light.primary", "value": "oklch(0.45 0.2 277)", "reason": "deeper accent" }]
```

- `pnpm exec spec tokens apply changes.json` refuses an unknown path, an invalid value or a
  pair below AA, and prints each token before and after.
- The same with `--write` updates `tokens.json`, the CSS and the table.
- `pnpm build` regenerates; `pnpm check` fails on invalid tokens, low contrast or a stale table.

<!-- tokens:start -->
| Color | Light | Dark |
| --- | --- | --- |
| `background` | oklch(0.957 0.014 277.1) | oklch(0.152 0.007 300.8) |
| `foreground` | oklch(0.225 0.046 271.3) | oklch(0.979 0.004 337.4) |
| `card` | oklch(0.986 0.007 277.2) | oklch(0.209 0.01 303.6) |
| `card-foreground` | oklch(0.225 0.046 271.3) | oklch(0.979 0.004 337.4) |
| `popover` | oklch(0.983 0.008 278.6) | oklch(0.233 0.019 314.4) |
| `popover-foreground` | oklch(0.225 0.046 271.3) | oklch(0.979 0.004 337.4) |
| `primary` | oklch(0.459 0.202 267.6) | oklch(0.64 0.225 27.9) |
| `primary-foreground` | oklch(1 0 0) | oklch(0.152 0.007 300.8) |
| `secondary` | oklch(0.936 0.022 274.7) | oklch(0.265 0.016 312.9) |
| `secondary-foreground` | oklch(0.225 0.046 271.3) | oklch(0.979 0.004 337.4) |
| `muted` | oklch(0.936 0.022 274.7) | oklch(0.265 0.016 312.9) |
| `muted-foreground` | oklch(0.47 0.042 269.3) | oklch(0.778 0.02 317.7) |
| `accent` | oklch(0.93 0.033 272.8) | oklch(0.29 0.058 27.9) |
| `accent-foreground` | oklch(0.225 0.046 271.3) | oklch(0.979 0.004 337.4) |
| `destructive` | oklch(0.548 0.204 22.7) | oklch(0.66 0.19 42) |
| `destructive-foreground` | oklch(1 0 0) | oklch(0.152 0.007 300.8) |
| `border` | oklch(0.865 0.03 271.1) | oklch(0.338 0.022 316.8) |
| `input` | oklch(0.621 0.043 269.2) | oklch(0.566 0.03 318.2) |
| `ring` | oklch(0.448 0.202 266.9) | oklch(0.72 0.17 27.9) |
| `ok` | oklch(0.51 0.137 150.1) | oklch(0.8 0.182 151.7) |
| `warn` | oklch(0.538 0.146 49) | oklch(0.837 0.164 84.4) |
| `info` | oklch(0.5 0.13 255) | oklch(0.82 0.09 253) |
| `art-route` | oklch(0.847184 0.075641 273.94) | oklch(0.710198 0.182235 25.85) |
| `art-stage` | oklch(0.901803 0.03315 278.138) | oklch(0.189578 0.019859 355.534) |
| `art-night` | oklch(0.125666 0.020757 303.352) | — |
| `art-black` | oklch(0 0 0) | — |
| `art-pure` | oklch(1 0 0) | — |
| `art-paper` | oklch(0.979078 0.007009 303.544) | — |
| `art-ink` | oklch(0.134895 0.024367 261.958) | — |
| `art-overlay` | oklch(0.184068 0.012933 307.606) | — |
| `art-halo` | oklch(0.976847 0.014284 307.931) | — |
| `art-hover` | oklch(0.239248 0.017918 305.161) | — |
| `error-text` | oklch(0.391894 0.120538 11.173) | oklch(0.855637 0.078905 14.94) |
| `error-surface` | oklch(0.967496 0.016402 8.163) | oklch(0.275007 0.044562 356.741) |
| `error-border` | oklch(0.735175 0.08138 5.321) | oklch(0.444812 0.094606 4.708) |
| `onboarding-scene-ink` | oklch(0.292717 0.089507 266.276) | oklch(0.972973 0.013246 28.865) |
| `onboarding-scene-muted` | oklch(0.397625 0.083667 265.376) | oklch(0.889086 0.024969 5.150) |
| `onboarding-scene-accent` | oklch(0.448239 0.201637 266.933) | oklch(0.794252 0.118630 19.408) |
| `onboarding-scene-rim` | oklch(0.448239 0.201637 266.933) | oklch(0.868143 0.070498 21.846) |
| `onboarding-scene-high` | oklch(0.960416 0.018597 265.984) | oklch(0.172538 0.024301 330.048) |
| `onboarding-scene-mid` | oklch(0.945426 0.025783 266.610) | oklch(0.172538 0.024301 330.048) |
| `onboarding-scene-low` | oklch(0.933145 0.031744 266.166) | oklch(0.172538 0.024301 330.048) |
| `onboarding-scene-orbit` | oklch(0.615784 0.191010 268.243) | oklch(0.625364 0.201423 15.124) |
| `onboarding-scene-core` | oklch(0.968520 0.014848 260.730) | oklch(0.235244 0.046682 355.498) |
| `onboarding-scene-shadow` | oklch(0.361884 0.124678 265.365) | oklch(0.180124 0.041100 353.439) |
| `onboarding-scene-glow` | oklch(0.627600 0.188991 266.982) | oklch(0.641737 0.210841 16.492) |
| `onboarding-scene-current` | oklch(0.879450 0.058452 267.044) | oklch(0.400789 0.109410 11.918) |
| `onboarding-scene-core-ink` | oklch(0.448239 0.201637 266.933) | oklch(0.839507 0.088188 22.527) |

| Token | Value |
| --- | --- |
| `radius` | 0.9375rem |
| `font.sans` | "Geist Variable", Inter, system-ui, sans-serif |
| `font.serif` | "Instrument Serif", Georgia, serif |
| `font.mono` | "Geist Mono Variable", ui-monospace, monospace |
| `shadow.sm` | 0 1px 2px rgb(26 38 94 / 8%) |
| `shadow.md` | 0 4px 12px rgb(26 38 94 / 12%) |
| `shadow.lg` | 0 12px 32px rgb(26 38 94 / 18%) |
| `breakpoint.sm` | 40rem |
| `breakpoint.md` | 48rem |
| `breakpoint.lg` | 64rem |
| `breakpoint.xl` | 80rem |
| `text.micro.size` | 0.75rem |
| `text.micro.leading` | 1.4 |
| `text.micro.tracking` | 0.01em |
| `text.meta.size` | 0.8125rem |
| `text.meta.leading` | 1.45 |
| `text.meta.tracking` | 0 |
| `text.ui.size` | 0.875rem |
| `text.ui.leading` | 1.45 |
| `text.ui.tracking` | 0 |
| `text.body.size` | 1rem |
| `text.body.leading` | 1.55 |
| `text.body.tracking` | 0 |
| `text.lead.size` | 1.125rem |
| `text.lead.leading` | 1.5 |
| `text.lead.tracking` | -0.01em |
| `text.heading.size` | 1.5rem |
| `text.heading.leading` | 1.2 |
| `text.heading.tracking` | -0.02em |
| `text.title.size` | 3.875rem |
| `text.title.leading` | 1.12 |
| `text.title.tracking` | -0.064em |
| `text.display.size` | 5.25rem |
| `text.display.leading` | 1.04 |
| `text.display.tracking` | -0.07em |
| `weight.regular` | 460 |
| `weight.medium` | 540 |
| `weight.strong` | 650 |
| `leading.tight` | 1.05 |
| `leading.body` | 1.55 |
| `leading.micro` | 1.4 |
| `leading.meta` | 1.45 |
| `leading.lead` | 1.5 |
| `leading.title` | 1.12 |
| `leading.display` | 1.04 |
| `leading.heading` | 1.2 |
| `tracking.tight` | -0.035em |
| `tracking.micro` | 0.06em |
| `tracking.lead` | -0.01em |
| `tracking.title` | -0.064em |
| `tracking.display` | -0.07em |
| `tracking.heading` | -0.02em |
| `duration.fast` | 100ms |
| `duration.base` | 150ms |
| `duration.slow` | 300ms |
| `ease.standard` | cubic-bezier(0.22, 1, 0.36, 1) |
<!-- tokens:end -->
