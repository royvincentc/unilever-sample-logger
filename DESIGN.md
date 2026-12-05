# Design: Nocturne Indigo

UL Sample Logger uses the Nocturne system from the IPI QC workspace, recoloured to deep navy, violet and ice. It replaces the earlier "Precision Lab" look (`design/README.md` describes that history). The app is dark only. `index.html` sets `data-theme="dark"`, and there is no theme switch.

## Where the styles live

`src/index.css` fixes the cascade order once:

```
@layer theme, base, components, utilities, legacy, tokens, foundation, controls, shell, routes;
```

Later layers win regardless of selector specificity. Tailwind utilities sit below every Nocturne layer, so a rule in `controls`, `shell` or `routes` beats a utility class on the same element. Target `ul-` hook classes or page roots, never bare elements. `legacy` remains in the order list but holds no rules. The retired Precision Lab and collaboration stylesheets live verbatim in a nested `foundation.carry` layer at the top of `base.css`, so they still rank below every direct Nocturne rule. Move a rule out of `carry` only when restyling the element it targets.

| File | Layer | Holds |
|---|---|---|
| `src/styles/tokens.css` | tokens | Brand inks, semantic colours, status, category, type, shape, motion |
| `src/styles/base.css` | foundation (+ `foundation.carry`) | Body, selection, focus ring, scrollbars, reduced-motion pause; retired legacy rules in `carry` |
| `src/styles/controls.css` | controls | `ul-btn`, `ul-field`, `ul-chip`, `ul-popover`, `ul-option`, `ul-cell`, `ul-check`, pagination |
| `src/styles/overlays.css` | controls | `ul-dialog`, `ul-backdrop`, `ul-toast`, `ul-badge`, `ul-offline`, notifications |
| `src/styles/shell.css` | shell | Rail (`lab-sidebar`), top bar (`lab-header`), mobile dock (`lab-bottom-nav`), drawer |
| `src/styles/scene.css` | shell | Microscope scene, home hero banner, login card |
| `src/styles/glyph.css` | shell | Route glyphs, the motion switch |
| `src/styles/routes/{log,records,lab,team}.css` | routes | Page skins scoped under `ul-page-*` / `collab-page` |

## Tokens

| Token | Value | Use | Contrast on `--bg-app` |
|---|---|---|---|
| `--bg-app` (`--brand-abyss`) | `#070a1c` | Page base | n/a |
| `--surface-1/2/3` | `#0f1430` / `#171d43` / `#212858` | Panels / raised and inputs / hover and selected | n/a |
| `--accent` (`--brand-violet`) | `#9b6bff` | Primary action, active nav, focus | 5.56 |
| `--accent-hover` | `#b291ff` | Hover, accent text on `--surface-3` | 7.84 |
| `--accent-soft` | `#1d1840` | Selected fill | n/a |
| `--ice` (`--brand-ice`) | `#6ef2ff` | Highlight, data, New sample call to action. Never a status. | 14.8 |
| `--accent-ink` | `#070a1c` | Text on violet or ice fills (white on violet is only 3.53) | n/a |
| `--text-1/2/3` | `#eef0ff` / `#b4b9dc` / `#8c92bd` | Body / secondary / muted | 17.3 / 10.2 / 6.5 |
| `--line` / `--line-strong` | 13% / 40% `#eef0ff` | Hairlines / control borders (≥3:1) | n/a |
| `--success/--warning/--critical/--info` | `#6FD3B0` `#F2B84B` `#FF6B5A` `#8DB8E0` | Status, each with a `-bg` tint | ≥ 7.0 |
| `--cat-envi/water/air/rm` | violet / ice / `#7c93ff` / `#e08bff` | Sample categories | n/a |

Rules:

- Status and category colour always comes with text or an icon. Info's steel blue sits close to ice, so info badges always carry an icon.
- Text-sized accent colour goes only on `--bg-app`, `--surface-1` or `--surface-2`. On `--surface-3`, use `--accent-hover`.

## Type, shape, motion

- **Type**
  - Geist Variable is the body font, Geist Mono Variable is for control numbers, times and table headers, and Unbounded Variable is for display headings.
  - All three come from `@fontsource-variable/*`, imported in `src/main.tsx`.
  - Headings use tight tracking (−.01 to −.03em). Counts use tabular numerals.
- **Shape**
  - Controls have a 10px radius, panels 20px, and pills are fully rounded.
  - Surfaces are `--surface-1` with a `--line` hairline. Avoid cards inside cards inside cards.
- **Motion**
  - Timing tokens: press 100ms, fast 160ms, base 240ms, enter 340ms, scene 650ms. Easing: `cubic-bezier(.16,1,.3,1)`. The framer constants in `src/design/motion.ts` match these.
  - Hover changes colour only, and press scales to .97.
  - Each route has a glyph (`MotionGlyph.tsx`). The home hero and login share the WebGL microscope scene (`src/scene/BlobField.tsx`, shader in `blob.frag.glsl.ts`): bacteria, then parasites, then molds and yeast, 12 s each with a crossfade, looping every 36 s.
- **Motion preference**
  - `src/motion.ts` `useWorkspaceMotion()` combines three things: the Settings "Interface motion" switch (stored under the `ul.motion` key), the system's `prefers-reduced-motion`, and whether the tab is visible.
  - The system setting always wins. With motion off, `MotionConfig` uses `reducedMotion="always"`.
- **Scene fallbacks**
  - The order is WebGL → `public/media/blob-loop.{webm,mp4}` → `blob-poster.webp`.
  - The poster shows immediately when motion is off or on constrained devices (`isConstrainedDevice()`).
  - To re-record the media, run `scripts/record-blob-loop.mjs`.

## Shell

- **Desktop rail (≥1024px)**
  - Groups:
    - Log: Home, New sample (ice call to action), Offline queue (badge)
    - Lab: Incubations, Calendar, History
    - Records: Live sheet, Logbook, Reports
    - Team: Shared boards, Whiteboard
  - Settings sits at the bottom. It's 240px wide, or 76px when collapsed.
- **Top bar**: glyph and title, online chip, and the violet New sample button on desktop.
- **Mobile dock (<1024px)**: Home · History · raised ice New sample · Queue · Menu (opens the rail as a dialog).

## Do not break

Tests and code rely on these names, so keep them:

- **Classes and IDs**: `lab-sidebar`, `lab-nav-link`, `lab-bottom-nav`, `lab-header`, `lab-main`, and `id="workspace-sidebar"`.
- **Accessible names**: listed in `docs/superpowers/plans/2026-12-05-nocturne-ul-redesign.md` §6.

Check any UI change in a real browser at 1440 and 390, using `tools/design-preview` (port 5190). There must be no page-level horizontal overflow, and wide tables scroll inside their own wrapper.
