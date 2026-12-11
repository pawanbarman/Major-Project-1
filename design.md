# Campus Lost & Found — Design System

Source of truth for the UI/UX redesign. Clean campus-app style: card feed on
home, WhatsApp-style two-pane messaging, one brand accent, semantic
lost/found colors. Stack stays as-is (Next 16, Tailwind v4 CSS-first, no UI
library, no client state library).

## Principles

1. Familiar over clever — social-feed home, WhatsApp messaging, standard form patterns.
2. Type and status are always visible — color never carries meaning alone.
3. Mobile-first, server-rendered — URL query params drive filters, server actions drive writes.

## Tokens

Defined in `src/app/globals.css` under `@theme`. Utilities: `bg-brand`,
`text-lost`, `bg-found-soft`, …

### Color

| Token          | Value      | Use                                            |
| -------------- | ---------- | ---------------------------------------------- |
| `brand`        | `#2563eb`  | Primary actions, links, own chat bubbles, active states |
| `brand-dark`   | `#1d4ed8`  | Brand hover                                    |
| `brand-soft`   | `#eff6ff`  | Soft accent bg (active nav, selected row)      |
| `lost`         | `#dc2626`  | Lost type/badge text                           |
| `lost-soft`    | `#fef2f2`  | Lost badge bg                                  |
| `found`        | `#16a34a`  | Found type/badge text                          |
| `found-soft`   | `#f0fdf4`  | Found badge bg                                 |
| page           | `neutral-50` | Page background (set in `layout.tsx`)        |
| surface        | `white`    | Cards, panels                                  |
| border         | `neutral-200` | Default borders                             |
| text primary   | `neutral-900` | Headings, body                              |
| text secondary | `neutral-600` | Descriptions, labels                          |
| text meta      | `neutral-500` | Timestamps, counts                            |
| danger         | `red-600`  | Destructive actions, form errors               |

Theme toggle in the Nav (sun/moon). Default follows `prefers-color-scheme`; a
saved `theme` in `localStorage` overrides it. Light and dark are driven by a
CSS-variable flip: the `.dark` class on `<html>` overrides the theme tokens,
so neutral tints, soft accents, and `surface` adapt globally with no
per-component `dark:` classes. Pinned colors (used under white text on
buttons): `white`, `brand`, `brand-dark`, `red-600`, `red-500`.

### Typography — Geist Sans (mono: Geist Mono)

| Level       | Style                              |
| ----------- | ---------------------------------- |
| Page title  | `text-2xl font-semibold`           |
| Section     | `text-lg font-semibold`            |
| Card title  | `text-base font-medium`            |
| Body        | `text-sm`                          |
| Meta/labels | `text-xs text-neutral-500`         |

### Shape & elevation

- Radius: `rounded-lg` controls, `rounded-xl` cards/panels, `rounded-full` pills/avatars.
- Borders before shadows; shadow only on interactive hover.
- Focus: `focus:ring-2 focus:ring-brand/40 focus:border-brand`.

## Layout system

- Shell: sticky header (`h-14`, phase 2) on `neutral-50` page; content below.
- Widths: feed `max-w-5xl`; post detail `max-w-5xl`; post form `max-w-2xl`;
  auth forms `max-w-md` centered card; messages full-bleed (no outer card).
- Breakpoints: feed grid 1 col → `sm:grid-cols-2` → `lg:grid-cols-3`;
  messages two-pane at `md`; post-detail sidebar at `lg`.

## Components

- **Button** (`FormParts.tsx`): primary (brand/white), ghost (white + border),
  danger (red). Size: `px-4 py-2 text-sm font-medium rounded-lg`,
  `disabled:opacity-60`.
- **TypeBadge**: pill, `text-xs font-medium`, lost = `lost-soft`/`lost`,
  found = `found-soft`/`found`, resolved = `neutral-100`/`neutral-600`.
- **Card** (`cardClass`): `rounded-xl border border-neutral-200 bg-white`.
- **Input** (`inputClass`): `rounded-lg border-neutral-300` + brand focus ring;
  label above (`labelClass`).
- **EmptyState**: dashed border, centered `text-sm neutral-600`, optional CTA.
- **Skeleton**: `neutral-200 animate-pulse` blocks (feed `loading.tsx`).
- **Chat bubble**: own = `bg-brand text-white rounded-xl rounded-br-sm`,
  other = `bg-white border border-neutral-200 rounded-xl rounded-bl-sm`;
  `max-w-[75%]`; group consecutive same-sender bubbles.

## Page specs

### Home `/` (phase 3)

Sticky filter bar under header: All/Lost/Found tabs + search + category +
location (GET params, server-filtered). Feed = responsive card grid.
Card: `aspect-[4/3]` image with overlaid type badge, title, meta row
(location · date · category), poster line. `?page=` "Load more" past 30.
Empty state per filter.

### Post detail `/posts/[id]` (phase 4)

Two-column desktop: main (large photo, description, full `<dl>` meta) |
sidebar card (poster, status, date; primary **Chat with poster** button →
`startConversation`; owner sees Resolve/Delete instead). Stacked on mobile.

### Compose `/posts/new` (phase 6)

Single column `max-w-2xl`. Segmented Lost/Found toggle at top (red/green
selected state), then grouped card sections: details, photo. Existing server
action unchanged.

### Messages `/messages?c=<id>` (phase 5) — WhatsApp two-pane

- `md+`: `grid-cols-[320px_1fr]` full height. Sidebar: conversation items
  (initials avatar, name, post title, last-message preview, relative time,
  active row = `brand-soft`). Chat pane: header (name, post title → detail,
  **View post**), scrolling bubble area, sticky composer.
- `<md`: no `?c` → full-screen list; with `?c` → full-screen thread with
  back arrow.
- 4s polling kept; `/messages/[id]` becomes a redirect to `?c=`.

### Auth / Archive / Admin (light touch)

Inherit tokens via shared classes. Auth pages: centered card, existing flows.

## Responsive rules

- No horizontal scroll; filter bar wraps.
- Touch targets ≥ 44px on mobile nav and CTAs.
- Messages pane and chat area scroll independently (`dvh` aware).

## Accessibility

- AA contrast (brand on white, badge pairs checked).
- Visible focus rings everywhere; `aria-current` on active nav/tabs.
- Existing `sr-only` labels and `role="alert"` errors kept.

## Deferred (do not build until asked)

- Unread badges, read receipts, typing indicators, realtime transport
- Infinite scroll (paged "Load more" instead), image lightbox
- Conversation search, toasts (keep `confirm()`), post editing
