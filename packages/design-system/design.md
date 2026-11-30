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
  In dark mode, the accent is light enough for links on the page and raised panels.
  Primary button text uses a near-black neutral that stays legible when the button is hovered.
- **Shape.** One `radius`; `rounded-sm`, `-md`, `-lg` and `-xl` derive from it. Three shadows, by elevation.
- **Motion.** `fast` for hover and press, `base` for most changes, `slow` for entering and leaving.
- **Dark.** Follows the system; a `.dark` or `.light` class on an ancestor overrides it.

Name a value by its token (`bg-primary`, `var(--primary)`). Give chart series
and other data visualizations named tokens in the same design system.

## Layout and effects

Use Tailwind layout utilities on the React component that owns the markup.
Share repeated layout through components such as the application frame.
Scope stylesheet rules to their owning surface for relationships that depend
on pseudo-elements, animation, system accessibility preferences, or other
selectors. Resolve colors through generated tokens, including the opaque
tones used to compose translucent chrome and artwork.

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
| `primary` | oklch(0.459 0.202 267.6) | oklch(0.629 0.225 27.9) |
| `primary-foreground` | oklch(1 0 0) | oklch(0.05 0.007 300.8) |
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
| `effect-glass-tone` | oklch(0.9877036 0.0057221923 264.53288) | oklch(0.2136732 0.015487912 316.30674) |
| `effect-rim-tone` | oklch(0.99999999 0 0) | oklch(0.94954619 0.028120961 355.42668) |
| `effect-shadow-tone` | oklch(0.29505023 0.10079359 269.99224) | oklch(0 0 0) |
| `effect-haze-tone` | oklch(0.80477324 0.088157569 270.08324) | oklch(0.4265217 0.14907139 15.256673) |
| `art-black` | oklch(0 0 0) | — |
| `art-pure` | oklch(0.99999999 0 0) | — |
| `art-route` | oklch(0.84718462 0.075525199 273.95358) | oklch(0.71019933 0.18229301 25.86663) |
| `art-stage` | oklch(0.90180411 0.03303722 278.19443) | oklch(0.18957876 0.019861613 355.60262) |
| `art-scrim` | oklch(0.12566622 0.020742925 303.38256) | — |
| `art-track` | oklch(0.97907878 0.0069196252 304.24366) | — |
| `art-track-shadow` | oklch(0.13489513 0.024346387 261.95189) | — |
| `art-station` | oklch(0.1840687 0.012915426 307.68322) | — |
| `art-station-hover` | oklch(0.23924865 0.017894344 305.22954) | — |
| `art-ambient-glow` | oklch(0.40330121 0.18093104 265.87952) | oklch(0.67692084 0.2129422 17.491009) |
| `art-page-overlay` | oklch(0.97766281 0.010677484 280.4789) | oklch(0.1492615 0.0090727565 307.77447) |
| `art-page-fade` | oklch(0.96880833 0.014825941 277.8543) | oklch(0.1492615 0.0090727565 307.77447) |
| `art-inference-overlay` | oklch(0.98500551 0.0069739674 268.54888) | oklch(0.1492615 0.0090727565 307.77447) |
| `api-method-foreground` | oklch(0.45235298 0.19336243 267.32855) | oklch(0.79758547 0.11719185 15.435091) |
| `theme-switch-glow` | oklch(0.7294898 0.15128363 4.270774) | — |
| `theme-switch-metal` | oklch(0.34972943 0.078649999 354.27404) | — |
| `theme-switch-core` | oklch(0.22848691 0.038147437 343.74699) | — |
| `theme-switch-lit` | oklch(0.95200451 0.027593336 351.93479) | — |
| `console-dialog-scrim` | oklch(0.319706 0.079536 266.588) | oklch(0.157785 0.018516 326.410) |
| `checkout-widget-canvas` | oklch(0.269528 0.013308 272.862) | — |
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
| `rounded.line` | 1px |
| `rounded.detail` | 3px |
| `rounded.compact` | 6px |
| `rounded.control` | 8px |
| `rounded.panel` | 24px |
| `rounded.pill` | 9999px |
| `keyframes.footer-scan` | to{translate:115% 0} |
| `keyframes.footer-cursor-blink` | 0%, 54%{opacity:0.8} 55%, 100%{opacity:0} |
| `keyframes.footer-pulse` | 0%{box-shadow:0 0 0 0 color-mix(in oklch, var(--ring) 45%, transparent)} 70%{box-shadow:0 0 0 6px transparent} 100%{box-shadow:0 0 0 0 transparent} |
| `keyframes.ember-lift` | 0%{transform:translate(0, 20px);opacity:0} 30%{opacity:0.84} 100%{transform:translate(var(--travel), -60px);opacity:0} |
| `keyframes.settle-in` | from{opacity:0;transform:translateY(9px)} to{opacity:1;transform:translateY(0)} |
| `keyframes.workspace-scene-in` | from{opacity:0} to{opacity:var(--workspace-scene-opacity, 0.29)} |
| `keyframes.site-reveal` | from{opacity:0.78;translate:0 var(--site-reveal-shift, 12px)} to{opacity:1;translate:0 0} |
| `keyframes.request-ticker-tick` | from{transform:translateX(0)} to{transform:translateX(1px)} |
| `keyframes.signal-ripple` | from{scale:0.82;opacity:0.82} to{scale:1.72;opacity:0} |
| `keyframes.site-response-appear` | from{opacity:0.72;translate:0 4px} to{opacity:1;translate:0 0} |
| `keyframes.gateway-trace-run` | 0%{inset-inline-start:0;opacity:0} 6%{opacity:1} 58%{inset-inline-start:calc(100% - 9px);opacity:1} 64%,
    100%{inset-inline-start:calc(100% - 9px);opacity:0} |
| `keyframes.workspace-content-in` | from{opacity:0.84;translate:0 5px} to{opacity:1;translate:0 0} |
| `keyframes.workspace-onboarding-lift` | from{opacity:0;transform:translateY(9px)} to{opacity:1;transform:translateY(0)} |
| `keyframes.workspace-onboarding-orbit` | to{transform:rotate(360deg)} |
| `keyframes.playground-content-in` | from{opacity:0.65;transform:translateY(3px)} to{opacity:1;transform:translateY(0)} |
| `animate.request-ticker` | request-ticker-tick 3.6s linear infinite |
| `animate.footer-scan` | footer-scan 9s linear infinite |
| `animate.terminal-scan` | footer-scan 11s linear infinite |
| `animate.terminal-cursor` | footer-cursor-blink 1.16s steps(1) infinite |
| `animate.terminal-pulse` | footer-pulse 2.6s var(--ease-standard) infinite |
| `animate.surface-enter` | settle-in 0.24s var(--ease-standard) both |
| `animate.workspace-enter` | settle-in 0.42s var(--ease-standard) both |
| `animate.home-heading` | settle-in 650ms var(--ease-standard) both |
| `animate.home-intro` | settle-in 650ms 70ms var(--ease-standard) both |
| `animate.scene-ember` | ember-lift 3.6s var(--ease-standard) both |
| `animate.workspace-scene` | workspace-scene-in 760ms var(--ease-standard) both |
| `animate.request-ripple` | signal-ripple 680ms var(--ease-standard) both |
| `animate.site-response` | site-response-appear 210ms var(--ease-standard) both |
| `animate.gateway-trace` | gateway-trace-run 7.5s var(--ease-standard) infinite |
| `animate.site-reveal` | site-reveal linear both |
| `animate.workspace-content-in` | workspace-content-in 280ms ease |
| `animate.workspace-onboarding-enter` | workspace-onboarding-lift 260ms cubic-bezier(0.2, 0.75, 0.3, 1) both |
| `animate.workspace-onboarding-step` | workspace-onboarding-lift 240ms ease-out both |
| `animate.workspace-onboarding-note` | workspace-onboarding-lift 200ms ease-out both |
| `animate.workspace-onboarding-orbit` | workspace-onboarding-orbit 12s linear infinite |
| `animate.playground-content-in` | playground-content-in 160ms ease-out both |
| `duration.fast` | 100ms |
| `duration.base` | 150ms |
| `duration.slow` | 300ms |
| `ease.standard` | cubic-bezier(0.22, 1, 0.36, 1) |
<!-- tokens:end -->
