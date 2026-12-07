# ChatPsyche Design System

## Direction
- **Aesthetic:** Tactile Light Minimalist / Archival Paper & Architectural Drafting Grid
- **Principles:** Warm stone drafting background (`#F3F1EC`) with subtle paper grain + hairline 36px graph grid, continuous vertical `max-w-6xl` layout rails, layered ivory paper sheets (`#FCFBF8`), crisp `1px` borders (`#D8D4C9`) with corner registration ticks, zero neon glows, and minimal text.

## Color Tokens
| Role | Hex | Usage |
|---|---|---|
| Drafting Ground (`--bg-canvas`) | `#F3F1EC` | Outer background with subtle paper grain + 36px grid |
| Paper Sheet (`--bg-surface`) | `#FCFBF8` | Primary layered paper cards, dropzone, report dossier |
| Paper Underlay (`--bg-underlay`) | `#F8F6F0` | Offset second sheet behind focal cards |
| Recessed Cell (`--bg-subtle`) | `#ECE9E0` | Stat cells, table headers, nav tracks, empty heatmap |
| Ink Primary (`--text-primary`) | `#161614` | Display headings, values, primary prose |
| Ink Secondary (`--text-secondary`) | `#525049` | Labels, metadata, axis ticks (>= 4.5:1 contrast) |
| Ink Muted (`--text-muted`) | `#737067` | Subtle delimiters, inactive tabs |
| Border Hairline (`--border`) | `#DCD8CC` | Primary `1px` structural lines and section dividers |
| Border Strong (`--border-strong`) | `#C6C1B3` | Interactive controls, inputs, registration ticks |
| Accent Primary (`--accent`) | `#175943` | Primary buttons, active indicators, specimen traces |
| Accent Hover (`--accent-hover`) | `#114433` | Primary CTA hover state |
| Accent Soft (`--accent-soft`) | `#E8F2ED` | Privacy pills, user message bubbles |
| Accent Ink (`--accent-ink`) | `#114433` | High-contrast ink on `#E8F2ED` |
| Semantic Amber (`--warning`) | `#B45309` | Silence gaps, reply latency trend, passcode indicator |
| Semantic Crimson (`--danger`) | `#B91C1C` | Errors, conflict metrics, brutal tone toggle |

## Surfaces & Structural Craft
- **Paper Background:** `.paper-canvas` applies a `36px × 36px` hairline grid (`rgba(22, 22, 20, 0.045)`) plus a subtle SVG turbulence paper grain (`opacity: 0.03`).
- **Architectural Frame:** `.page-rails` frames the app within continuous `1px` left/right rails (`max-w-6xl mx-auto border-x border-[#DCD8CC]`) on desktop.
- **Paper Sheet:** `.paper-sheet` pairs `#FCFBF8` fill, `1px solid #D8D4C9` border, `inset 0 1px 0 rgba(255,255,255,0.85)`, and directional paper shadow (`0 1px 2px rgba(22,22,20,0.05), 0 10px 24px -14px rgba(22,22,20,0.12)`).
- **Registration Ticks:** Crisp `+` / `L`-bracket hairline ticks at key focal corners and section dividers.

## Typography
- **Display / Headings (`--font-display`):** `Bricolage Grotesque` (500, 600, 700; tight `-0.025em` tracking)
- **Body / UI (`--font-sans`):** `Onest` (+ `Noto Sans Devanagari` fallback)
- **Metrics / Code / Timestamps (`--font-mono`):** `JetBrains Mono` (`tabular-nums`)
