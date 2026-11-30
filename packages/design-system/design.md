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

- **Type.** Use the defined font weights and letter-spacing roles. The numeric
  weight names preserve intermediate values on the variable font.
- **Stacking.** Use the shared `z` levels in the theme for artwork, surfaces,
  floating controls, and navigation.

Vibestack 0.2.1 validates font size tokens as lengths in `px` or `rem` and line
height tokens as numbers or lengths in those units. The homepage uses fluid
`clamp()` sizing. Docs use an `em` size and a theme-relative line height, and
the preview captions use the CSS `normal` metric. These values stay with their
owning components. The compiler would need to accept those CSS values before
Sonnely can enable both token scales with the stock design lint rules.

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
| `quiet-surface` | oklch(0.9648532 0.0121107 276.9123435) | oklch(0.1678523 0.007834 301.7566171) |
| `trace-progress` | oklch(0.63565 0.1246 268.79) | oklch(0.5481 0.1034 355.905) |
| `trace-active` | oklch(0.40786 0.17392 267.692) | oklch(0.76662 0.14012 18.81) |
| `model-hover` | oklch(0.9624956 0.0177915 273.7906143) | oklch(0.2411543 0.0266996 14.988859) |
| `workspace-preview-hover` | oklch(0.9700771 0.0108473 276.9042952) | oklch(0.1782136 0.0083793 302.3022465) |
| `expanded-question` | oklch(0.9697749 0.0144335 274.2707373) | oklch(0.2307761 0.0197411 6.3100688) |
| `expanded-question-edge` | oklch(0.6758542 0.1031147 272.5753948) | oklch(0.5086478 0.0869514 20.4407496) |
| `theme-switch-active-glow` | oklch(0.634889 0.127323 272.3146202) | oklch(0.8069523 0.1070903 25.9972081) |
| `theme-switch-active-metal` | oklch(0.793358 0.0768992 273.4760557) | oklch(0.4206209 0.0925485 27.8623035) |
| `theme-switch-active-core` | oklch(0.9703348 0.0141752 274.3153259) | oklch(0.2299911 0.019226 5.3849993) |
| `theme-switch-hover` | oklch(0.7947998 0.068266 346.0869109) | oklch(0.5195866 0.0824914 357.5383562) |
| `menu-active-edge` | oklch(0.6844649 0.0995894 272.6568737) | oklch(0.5009033 0.0837546 19.8463412) |
| `footer-proof-surface` | oklch(0.97672 0.00924 277.168) | oklch(0.19076 0.00904 302.704) |
| `model-mark-smoke` | oklch(0.814 0.067 272.75) | oklch(0.37875 0.0545 331.65) |
| `control-focus-edge` | oklch(0.50336 0.15112 267.636) | oklch(0.67072 0.1252 5.59601) |
| `primary-over` | oklch(0.39015 0.1717 281.46) | oklch(0.53465 0.19125 23.715) |

| Token | Value |
| --- | --- |
| `radius` | 0.9375rem |
| `font.sans` | "Geist Variable", Inter, system-ui, sans-serif |
| `font.serif` | "Instrument Serif", Georgia, serif |
| `font.mono` | "Geist Mono Variable", ui-monospace, monospace |
| `shadow.sm` | 0 1px 2px rgb(26 38 94 / 8%) |
| `shadow.md` | 0 4px 12px rgb(26 38 94 / 12%) |
| `shadow.lg` | 0 12px 32px rgb(26 38 94 / 18%) |
| `shadow.request-frame` | inset 0 -25px 29px -27px color-mix(in srgb,var(--art-black) 70%,transparent),inset 0 1px 0 color-mix(in srgb,var(--art-pure) 23%,transparent) |
| `shadow.request-pulse` | 0 0 4px 2px var(--art-route),0 0 18px 6px var(--art-route) |
| `shadow.station-control` | 0 1px 8px color-mix(in srgb,var(--art-black) 44%,transparent) |
| `shadow.station-selected` | 0 0 0 4px color-mix(in srgb,var(--effect-rim-tone) 28%,transparent),0 2px 14px color-mix(in srgb,var(--art-black) 44%,transparent) |
| `shadow.request-caption` | 0 22px 38px -32px light-dark(color-mix(in srgb,var(--effect-shadow-tone) 12%,transparent),color-mix(in srgb,var(--effect-shadow-tone) 42%,transparent)),inset 0 1px 0 light-dark(color-mix(in srgb,var(--effect-rim-tone) 95%,transparent),color-mix(in srgb,var(--effect-rim-tone) 13%,transparent)) |
| `shadow.home-panel` | inset 0 1px 0 light-dark(color-mix(in srgb,var(--effect-rim-tone) 95%,transparent),color-mix(in srgb,var(--effect-rim-tone) 13%,transparent)), var(--shadow-home-elevation) |
| `shadow.segment-selected` | inset 0 0 0 1px var(--border),0 2px 5px light-dark(color-mix(in srgb,var(--effect-shadow-tone) 12%,transparent),color-mix(in srgb,var(--effect-shadow-tone) 42%,transparent)) |
| `shadow.route-glow` | 0 0 8px color-mix(in oklch,var(--ring) 65%,transparent) |
| `shadow.edge-highlight` | inset 0 1px 0 light-dark(color-mix(in srgb,var(--effect-rim-tone) 95%,transparent),color-mix(in srgb,var(--effect-rim-tone) 13%,transparent)) |
| `shadow.platform-inline-divider` | -1px 0 0 var(--border) |
| `shadow.platform-block-divider` | 0 -1px 0 var(--border) |
| `shadow.theme-switch` | inset 0 2px 5px light-dark(color-mix(in srgb,var(--effect-shadow-tone) 12%,transparent),color-mix(in srgb,var(--effect-shadow-tone) 42%,transparent)),0 1px 0 light-dark(color-mix(in srgb,var(--effect-rim-tone) 95%,transparent),color-mix(in srgb,var(--effect-rim-tone) 13%,transparent)) |
| `shadow.theme-switch-lamp` | inset 0 1px 0 color-mix(in srgb,var(--theme-switch-glow) 42%,transparent),0 0 12px color-mix(in srgb,var(--theme-switch-glow) 36%,transparent) |
| `shadow.mobile-navigation` | 0 16px 46px light-dark(color-mix(in srgb,var(--effect-shadow-tone) 12%,transparent),color-mix(in srgb,var(--effect-shadow-tone) 42%,transparent)),inset 0 1px light-dark(color-mix(in srgb,var(--effect-rim-tone) 95%,transparent),color-mix(in srgb,var(--effect-rim-tone) 13%,transparent)) |
| `shadow.menu-control` | inset 0 1px 0 light-dark(color-mix(in srgb,var(--effect-rim-tone) 95%,transparent),color-mix(in srgb,var(--effect-rim-tone) 13%,transparent)),0 1px 2px light-dark(color-mix(in srgb,var(--effect-shadow-tone) 12%,transparent),color-mix(in srgb,var(--effect-shadow-tone) 42%,transparent)) |
| `shadow.home-elevation` | 0 10px 25px light-dark(color-mix(in srgb,var(--effect-shadow-tone) 7%,transparent),color-mix(in srgb,var(--art-black) 21%,transparent)) |
| `shadow.scene-ember` | 0 0 10px 2px var(--ring) |
| `shadow.chrome-glass` | inset 0 1px 0 light-dark(color-mix(in srgb,var(--effect-rim-tone) 95%,transparent),color-mix(in srgb,var(--effect-rim-tone) 13%,transparent)),0 10px 36px light-dark(color-mix(in srgb,var(--effect-shadow-tone) 12%,transparent),color-mix(in srgb,var(--effect-shadow-tone) 42%,transparent)) |
| `shadow.panel-depth` | inset 0 1px 0 light-dark(color-mix(in srgb,var(--effect-rim-tone) 95%,transparent),color-mix(in srgb,var(--effect-rim-tone) 13%,transparent)), 0 7px 24px light-dark(color-mix(in srgb,var(--effect-shadow-tone) 12%,transparent),color-mix(in srgb,var(--effect-shadow-tone) 42%,transparent)) |
| `shadow.primary-highlight` | inset 0 1px 0 color-mix(in srgb, var(--art-pure) 22%, transparent), 0 6px 15px light-dark(color-mix(in srgb,var(--effect-shadow-tone) 12%,transparent),color-mix(in srgb,var(--effect-shadow-tone) 42%,transparent)) |
| `shadow.correspondence-paper` | 0 22px 48px color-mix(in oklch,var(--primary) 9%,transparent) |
| `shadow.correspondence-paper-light` | 0 24px 55px color-mix(in oklch,var(--primary) 11%,transparent) |
| `shadow.correspondence-sheet-light` | 0 26px 60px color-mix(in oklch,var(--primary) 12%,transparent) |
| `shadow.correspondence-paper-dark` | 0 26px 60px color-mix(in oklch,var(--primary) 7%,transparent), 0 18px 40px color-mix(in srgb,var(--art-black) 24%,transparent) |
| `shadow.workspace-preview-depth` | 0 14px 26px -14px light-dark(color-mix(in srgb,var(--effect-shadow-tone) 12%,transparent),color-mix(in srgb,var(--effect-shadow-tone) 42%,transparent)) |
| `shadow.theme-switch-active-lamp` | inset 0 1px 0 color-mix(in srgb,var(--theme-switch-active-glow) 42%,transparent),0 0 12px color-mix(in srgb,var(--theme-switch-active-glow) 36%,transparent) |
| `breakpoint.sm` | 40rem |
| `breakpoint.md` | 48rem |
| `breakpoint.lg` | 64rem |
| `breakpoint.xl` | 80rem |
| `dropShadow.request-track` | 0 1px 1px color-mix(in srgb,var(--art-track-shadow) 82%,transparent) |
| `dropShadow.theme-switch-icon` | 0 0 3px var(--theme-switch-glow) |
| `dropShadow.theme-switch-active-icon` | 0 0 3px var(--theme-switch-active-glow) |
| `rounded.line` | 1px |
| `rounded.detail` | 3px |
| `rounded.compact` | 6px |
| `rounded.control` | 8px |
| `rounded.panel` | 24px |
| `rounded.pill` | 9999px |
| `gradient.terminal-edge` | linear-gradient(90deg,transparent,color-mix(in oklch,var(--ring) 62%,var(--border)) 50%,transparent) |
| `gradient.terminal-scan` | linear-gradient(100deg,transparent 36%,color-mix(in oklch,var(--ring) 7%,transparent) 50%,transparent 64%) |
| `gradient.terminal-toolbar` | linear-gradient(90deg,color-mix(in oklch,var(--ring) 9%,transparent),transparent 42%) |
| `gradient.trace-signal` | linear-gradient(90deg,color-mix(in oklch,var(--ring) 68%,var(--border)),var(--ring)) |
| `gradient.section-divider` | linear-gradient(90deg,transparent,color-mix(in oklch,var(--ring) 56%,var(--border)) 50%,transparent) |
| `gradient.route-signal` | linear-gradient(90deg,color-mix(in oklch,var(--ring) 72%,var(--border)),var(--ring)) |
| `gradient.workspace-preview-edge` | linear-gradient(90deg,color-mix(in oklch,var(--ring) 8%,transparent),transparent 46%) |
| `gradient.feature-banner` | linear-gradient(90deg,var(--background) 3%,light-dark(color-mix(in srgb,var(--art-page-overlay) 93%,transparent),color-mix(in srgb,var(--art-page-overlay) 89%,transparent)) 43%,light-dark(color-mix(in srgb,var(--art-page-fade) 57%,transparent),color-mix(in srgb,var(--art-page-fade) 48%,transparent))) |
| `gradient.inference-banner` | linear-gradient(90deg,light-dark(color-mix(in srgb,var(--art-inference-overlay) 97%,transparent),color-mix(in srgb,var(--art-inference-overlay) 96%,transparent)),light-dark(color-mix(in srgb,var(--art-inference-overlay) 89%,transparent),color-mix(in srgb,var(--art-inference-overlay) 86%,transparent)) 36%,transparent 76%) |
| `gradient.inference-banner-mobile` | linear-gradient(180deg,transparent 12%,light-dark(color-mix(in srgb,var(--art-inference-overlay) 78%,transparent),color-mix(in srgb,var(--art-inference-overlay) 65%,transparent)) 53%,light-dark(color-mix(in srgb,var(--art-inference-overlay) 98%,transparent),color-mix(in srgb,var(--art-inference-overlay) 97%,transparent)) 92%) |
| `gradient.wordmark` | linear-gradient(175deg,var(--foreground) 32%,color-mix(in srgb,var(--foreground) 84%,var(--ring))) |
| `gradient.footer-divider` | linear-gradient(90deg,var(--border),color-mix(in oklch,var(--ring) 62%,var(--border)) 50%,var(--border)) |
| `gradient.footer-scan` | linear-gradient(100deg,transparent 34%,color-mix(in oklch,var(--ring) 8%,transparent) 50%,transparent 66%) |
| `gradient.onboarding-scene` | linear-gradient(175deg,light-dark(color-mix(in srgb,var(--onboarding-scene-high) 86%,transparent),color-mix(in srgb,var(--onboarding-scene-high) 45%,transparent)),light-dark(color-mix(in srgb,var(--onboarding-scene-mid) 49%,transparent),color-mix(in srgb,var(--onboarding-scene-mid) 64%,transparent)) 49%,light-dark(color-mix(in srgb,var(--onboarding-scene-low) 94%,transparent),color-mix(in srgb,var(--onboarding-scene-low) 88%,transparent)) 89%) |
| `gradient.request-veil` | linear-gradient(180deg,transparent 62%,color-mix(in srgb,var(--art-scrim) 24%,transparent) 100%) |
| `gradient.onboarding-wordmark` | linear-gradient(175deg,var(--onboarding-scene-ink) 32%,color-mix(in srgb,var(--onboarding-scene-ink) 84%,var(--ring))) |
| `weight.480` | 480 |
| `weight.520` | 520 |
| `weight.540` | 540 |
| `weight.550` | 550 |
| `weight.560` | 560 |
| `weight.570` | 570 |
| `weight.580` | 580 |
| `weight.590` | 590 |
| `weight.610` | 610 |
| `weight.620` | 620 |
| `weight.630` | 630 |
| `weight.640` | 640 |
| `weight.650` | 650 |
| `weight.660` | 660 |
| `weight.690` | 690 |
| `weight.normal` | 400 |
| `weight.medium` | 500 |
| `weight.semibold` | 600 |
| `weight.bold` | 700 |
| `tracking.wordmark` | -0.065em |
| `tracking.closing-heading` | -0.064em |
| `tracking.hero-heading` | -0.062em |
| `tracking.pricing-heading` | -0.06em |
| `tracking.display-heading` | -0.055em |
| `tracking.letter-title` | -0.048em |
| `tracking.page-heading` | -0.045em |
| `tracking.compact-heading` | -0.04em |
| `tracking.section-heading` | -0.035em |
| `tracking.card-heading` | -0.032em |
| `tracking.letter-heading` | -0.03em |
| `tracking.tight` | -0.025em |
| `tracking.numeric-value` | -0.02em |
| `tracking.detail-heading` | -0.018em |
| `tracking.summary-heading` | -0.015em |
| `tracking.label-tight` | -0.01em |
| `tracking.meta` | 0.02em |
| `tracking.wide` | 0.025em |
| `tracking.footer-meta` | 0.03em |
| `tracking.code-controls` | 0.04em |
| `tracking.caption` | 0.045em |
| `tracking.wider` | 0.05em |
| `tracking.eyebrow` | 0.06em |
| `tracking.table-heading` | 0.07em |
| `tracking.table-caption` | 0.075em |
| `tracking.eyebrow-wide` | 0.095em |
| `tracking.widest` | 0.1em |
| `tracking.section-label` | 0.11em |
| `tracking.letter-label` | 0.12em |
| `z.0` | 0 |
| `z.1` | 1 |
| `z.2` | 2 |
| `z.3` | 3 |
| `z.4` | 4 |
| `z.5` | 5 |
| `z.6` | 6 |
| `z.7` | 7 |
| `z.8` | 8 |
| `z.10` | 10 |
| `z.11` | 11 |
| `z.35` | 35 |
| `z.40` | 40 |
| `z.100` | 100 |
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
