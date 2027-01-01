# UI Design System & Guidelines

These guidelines cover layout, styling, UI states, interaction patterns, and accessibility of **Airost Intranet** (`client/`).

For frontend architecture, directory layout, state management, API wrappers, component reuse inventory, and testing rules, see [`frontend-design.md`](frontend-design.md). Older notes in `docs/archive/phase2-specs/` (such as `DESIGN.md` and `SCREEN_SPEC.md`) are historical snapshots. Visual design decisions are pending the review described in section 2.

---

## 1. AI Coding Agent & Contributor Workflow (UI Changes)

Before creating or changing UI styling, layout, or interactions:

1. **Read this file and [`frontend-design.md`](frontend-design.md) first.**
2. **Reuse existing visual patterns.** Match the owning feature's established palette, spacing, and components instead of introducing new styles.
3. **Stay inside scope.** Do not restyle unrelated screens or mix palettes across modules.
4. **Flag discrepancies.** If this guide, another doc, and the live code disagree, report the discrepancy instead of silently picking one.

---

## 2. Visual Design System — To Be Discussed

**Pending design approval:** AI agents must not establish new visual tokens for colors, typography, spacing, border radius, or shadows. Preserve existing feature styling until the team approves the Figma design system.

The following design decisions are pending a separate design issue, a Figma design, and team approval. Do not treat values from the archived [DESIGN.md](../archive/phase2-specs/DESIGN.md) or the current implementation as approved project-wide tokens.

| Area | Decision to discuss |
| :--- | :--- |
| Colors | Brand, neutral, semantic feedback, navigation, and feature palettes, including accessible color combinations. |
| Typography | Font families, weights, type scale, line heights, and letter spacing. |
| Spacing and sizing | Spacing scale, component padding, gaps, control sizes, and layout dimensions. |
| Icons | Icon sizes and stroke guidance for inline, navigation, and other UI icons. |
| Border radius | Radius scale and its application to controls, cards, dialogs, and pills. |
| Shadows and elevation | Shadow scale and when to use each elevation level. |

The archived design describes a Documentation screen. Existing styles may be reused to maintain consistency within a feature until the team approves the design system. Record proposed shared tokens in the design issue before adopting them across features.

---

## 3. Layout Consistency & Navigation Shell

- Authenticated routes render inside `Layout` (`client/src/app/layout/Layout.js`) and pair the responsive `Sidepanel` with `<Outlet />`.
- **Desktop (`>= 768px` / `md:`):** Horizontal flex shell (`flex-direction: row`). The sidebar is `position: sticky; top: 0; height: 100vh`.
- **Mobile (`< 768px`):** Vertical shell with a fixed `56px` black top header (`.mobile-header`). `.outlet--with-mobile-header` adds `padding-top: 56px`. The sidebar becomes a slide-out drawer with backdrop click and `Escape` close.
- **Full-height page containers:** When a page scrolls internally, account for the mobile header height.
- **Prevent flex/grid blowout:** Always include `min-w-0` on flex/grid children that contain text, tables, or scrollable regions. Use `overflow-wrap: anywhere` or `truncate` (`overflow-hidden text-ellipsis whitespace-nowrap`) for long names, emails, and URLs.

---

## 4. Responsive Design

Use **mobile-first** Tailwind breakpoints aligned with the app shell. The shell switches at `md:`. The other layout behaviors below are examples to review for each screen:

| Breakpoint | Width | Behavior |
| :--- | :--- | :--- |
| Base (mobile) | `< 640px` | Single-column layouts, stacked actions, `p-4` or `p-3`, mobile top header + drawer |
| `sm:` | `>= 640px` | Slightly larger headings/padding, horizontal button groups where space allows |
| `md:` | `>= 768px` | **Shell switchover:** sticky desktop sidebar replaces mobile header/drawer |
| `lg:` | `>= 1024px` | Two-column content grids, wider tables without cramped columns |
| `xl:` | `>= 1280px` | Generous workspace spacing; avoid overly wide reading lines |

- Verify layouts do not cause unintended horizontal page overflow on narrow mobile screens (`320–375px`). Put horizontal scrolling only on data tables or Kanban boards that genuinely require it.
- Provide comfortably sized touch targets on mobile. Final control dimensions are part of the design review in section 2.

---

## 5. CSS Organization & Styling Conventions

1. **Prefer Tailwind utility classes** in JSX for straightforward layout, spacing, colors, and responsive variants.
2. **Use DaisyUI component classes** (`btn`, `modal`, `loading`, `badge`, etc.) for standard interactive primitives.
3. **Feature-scoped CSS files:** Only add a stylesheet under `client/src/features/<feature>/styles/<Name>.css` when utility classes would become repetitive or unreadable (e.g., complex responsive grids or reusable variant classes).
4. **Prefix custom class names** with the feature name (e.g. `.dashboard-*`, `.doc-*`, `.side-*`) to avoid style collisions across modules.
5. **Avoid global overrides and `!important`:** Do not add global element rules to `App.css` or override third-party library classes globally unless necessary for a documented bug (such as the DaisyUI `scrollbar-gutter` fix in `App.css`).
6. **Avoid inline `style={{ ... }}`** except for truly dynamic runtime values (e.g., computed progress bar widths).

---

## 6. UI States & Interaction Guidelines

Every data-driven view and interactive control should handle relevant states explicitly. Styling follows the owning feature until the design system is approved:

| State | Standard Behavior |
| :--- | :--- |
| **Loading** | Full-app/route loading: centered DaisyUI spinner (`loading loading-spinner loading-lg text-primary`). Section/card loading: concise status message (`role="status"`) or subtle skeleton. Action button loading: show spinner/pending label and disable to prevent duplicate submits. |
| **Empty** | Show a clear, concise message explaining why no items are shown (e.g., no projects yet vs no search matches) and offer the primary next action or filter-reset action when the user is allowed to take it. |
| **Success** | Provide immediate, clear feedback (updated UI state, inline confirmation banner, or toast message). Do not rely on color alone to indicate success. |
| **Error** | Use `role="alert"` and display a readable message derived from `normalizeError` / API response (never raw stack traces or internal errors). Offer a **Try again** button for recoverable fetch failures. |
| **Disabled** | Set the native `disabled` attribute (not just a CSS class), reduce visual emphasis (e.g. `opacity-50` or muted border/text), use `cursor-not-allowed`, and keep dimensions stable so layouts do not jump. |
| **Hover & Active** | Apply subtle background, border, or opacity transitions (`transition-colors` / `150ms ease`). Keep interactive feedback clear without jarring layout shifts. |
| **Focus (`:focus-visible`)** | Every interactive element must display a clear keyboard focus indicator (e.g. a visible outline or ring). Never suppress outline without a visible replacement. |

---

## 7. Accessibility (A11y) Standards

- **Semantic HTML:** Use `<header>`, `<nav>`, `<main>`, `<section>`, `<button>`, `<a>`, and heading levels (`<h1>` → `<h2>` → `<h3>`) in logical order. Use `<button type="button">` for actions (never clickable `<div>`s or `<span>`s).
- **Accessible names:** Provide `aria-label` on icon-only buttons (menu, close, edit, overflow). Mark purely decorative icons/images with `aria-hidden="true"` or `alt=""`.
- **Keyboard support & modals:** Use `Modal.js` so dialogs trap focus, close on `Escape` (when allowed), restore focus to the triggering element on close, and set `aria-modal="true"` / `aria-labelledby`.
- **Live announcements:** Use `role="status"` for loading/non-urgent empty states and `role="alert"` for error messages and destructive confirmations.
- **Color contrast (WCAG AA):** Target at least **4.5:1** contrast for normal text and **3:1** for large text (at least 14pt bold or 18pt regular). Required visual information identifying UI controls and their states should meet **3:1** against adjacent colors. Do not rely on color alone to convey status or errors.
- **Form labels:** Associate every form input with a visible `<label>` (via `htmlFor` / `id`) or explicit `aria-label`. Link validation errors cleanly.

---

## 8. Known Visual Discrepancies & Review Items

Review these observations during the design discussion. Implementation changes require an assigned issue:

1. **Coexisting feature palettes:** Dashboard (`#142f3d` slate/teal) and Documentation (`#FF7B7B` coral / `#0DC414` green) use distinct visual palettes. Standardizing into a single club-wide palette requires a separate design decision.
2. **DaisyUI theme attribute mismatch:** `client/src/index.js` sets `data-theme="cupcake"` on `<React.StrictMode>` (which does not render a DOM element, so the attribute has no effect), while `client/tailwind.config.js` enables only `themes: ["light"]`.
3. **Legacy contrast review items (from archived `DESIGN.md`):** `#FF7B7B` heading on white, `#0DC414` button fill with white text, and `#ADADAD` active nav background with white text should be verified/adjusted before expanding those tokens to new modules.
