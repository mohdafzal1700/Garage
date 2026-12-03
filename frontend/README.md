# Garage Follow-up: web app (React)

The front end for the **Garage Service Follow-up Software** described in
`../Garage_Followup_Project_Report.pdf`: *know who is due, follow up, and see who came back.*

It runs today with **mock data** (an in-browser demo backend), and it is built to talk to the
planned **Django + Django REST Framework** backend later without changing any screen.

## Run it

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Sign in with a demo account (buttons on the login page do it in one tap):

| Account | Username | Password | Sees |
|---|---|---|---|
| Owner (Suresh Menon) | `owner` | `demo123` | Everything, incl. Reports & Settings |
| Front desk (Anjali Nair) | `staff` | `demo123` | Today, Customers, Job cards |

Other scripts: `npm run build` (type-check + production build), `npm run preview`, `npm run lint`.

## What is in it (PDF section 6)

| Screen | What works |
|---|---|
| **Today** | Overdue, callbacks due, arriving today, due in the next 7 days; progress ring, 7-day outlook, today's log |
| **Follow-up panel** | Booked / Call later / No answer / Not due yet / Went elsewhere, with the required dates and reasons; earlier attempts |
| **Customers** | Search by name, phone or vehicle number; filters; customer page with vehicles, service ring, history, do-not-contact |
| **Add customer & vehicle** | One short form, duplicate phone/vehicle warnings while typing, next due date preview |
| **Job cards** | Board (desktop) / tabs (phone); open from an arriving booking, start, complete, cancel |
| **Reports** (owner) | Followed up → booked → came in → billed after follow-up; per-day chart (with table view), results, staff, record list, CSV export |
| **Settings** (owner) | Garage, team, follow-up defaults, WhatsApp text (English + Malayalam), CSV import with preview, data & privacy |

The follow-up rules of PDF section 5 are applied by the demo backend in `src/mocks/rules.ts`
(missed bookings return to the list, Not due yet moves the due date, a linked job card counts as
"came in", completing a periodic service closes the cycle and proposes the next due date in one
step, repair-only jobs don't reset the schedule, Went elsewhere closes the cycle with a reason).
That file doubles as the reference for the Django services and their pytest cases.

Also: `Ctrl K` command palette, phone-first layout with bottom navigation and bottom sheets,
optimistic updates, skeleton loading, offline banner.

**Glass design.** A soft pastel canvas with frosted-glass surfaces: cards are translucent with a
lit edge (no live blur, so long lists scroll smoothly on any laptop); the sidebar, top/bottom bars,
panels, dialogs, menus, search and toasts use a real backdrop blur (with the `-webkit-` prefix for
Safari). Windows' "Transparency effects: off" and macOS "Reduce transparency" keep the look but
make floating panels more solid. Shortcuts show ⌘ on Macs and Ctrl on Windows. The glass
utilities (`glass-card`, `glass-pop`, `glass-bar`, `glass-tray`, `glass-overlay`) live in
`src/index.css`.

**Look & size.** White (light) theme only, even when the computer is in dark mode. Pages use the
full screen width. On desktop (1024 px and wider) everything renders at **72%** of the base size
at browser zoom 100% (**80%** on Retina/HiDPI screens such as Macs, whose pixels are physically
smaller, so it looks the same size); phones stay at 100% for thumb-sized buttons. To make the desktop bigger or
smaller, change the one `font-size: 72%` line in `src/index.css`. All sizes are in `rem`, so text,
spacing, icons and panels scale together.

### Demo mode notes

- Data lives in this browser's `localStorage`. **User menu → Reset demo data** starts fresh.
- Dates stay relative to today: opening the demo on a later day shifts all dates forward, so the
  Today list never goes stale and anything you added is kept.
- Calls and WhatsApp are **simulated** (no real call or message is sent). The WhatsApp preview has an
  "Open WhatsApp" button if you want to try it with your own number.
- Excel import: the demo reads `.csv` (Excel → *Save as → CSV*). With Django, parse `.xlsx` on the
  server. Use **Try a sample file** to see row errors and duplicate warnings.
- The Malayalam message template should be checked by a native speaker before real use.

## Project layout

```
src/
  pages/            one file per screen (lazy-loaded except Today)
  features/         follow-up panel, job cards, customers, today, reports, settings
  components/ui/    design system: button, input, sheet, dialog, badge, segmented, …
  components/layout app shell, sidebar, bottom nav, command palette, auth guards
  queries/          TanStack Query hooks (cache keys + invalidation)
  lib/api/          types.ts (API contract), client.ts (fetch + CSRF + DRF errors), endpoints.ts
  mocks/            demo backend: seed data, business rules, route handlers
```

Stack: React 19, TypeScript 7, Vite 8, React Router 8, TanStack Query 5, Tailwind CSS 4,
Radix UI, motion, react-hook-form, Recharts (Reports only), cmdk, sonner, date-fns.

## Connecting the Django backend

1. Set `VITE_API_MODE=live` in `.env` and run Django on `127.0.0.1:8000`. `npm run dev` proxies
   `/api` there, so the app and API share one origin (session cookie + CSRF, as the PDF specifies).
   The demo backend is code-split and is never downloaded in live mode.
2. Implement the endpoints below with DRF. The client already follows DRF conventions:
   - **Auth:** Django session authentication. The client calls `GET /api/auth/csrf/` (use
     `@ensure_csrf_cookie`) and sends the `csrftoken` cookie back as `X-CSRFToken` on every
     POST/PATCH/DELETE.
   - **Errors:** `{"detail": "…"}`, `{"field": ["…"]}`, `{"non_field_errors": ["…"]}` and nested
     `{"vehicles": [{"registration_number": ["…"]}]}` show up next to the right form field. A 403
     "Authentication credentials were not provided." sends the user to login.
   - **Lists:** `PageNumberPagination` (`count`, `next`, `previous`, `results`, `?page=`).
   - **Fields:** snake_case as in `src/lib/api/types.ts`. Dates are `YYYY-MM-DD`, money is a decimal
     string (DRF's default).
   - **Never trust a business id from the browser:** the client never sends one. Scope every
     queryset to `request.user`'s business.
3. Production: `npm run build` and serve `dist/` from Django (for example WhiteNoise plus a
   catch-all view returning `index.html` for non-`/api` paths). If the assets are served under
   `/static/`, add `base: '/static/'` to `vite.config.ts`.

### API contract (all under `/api`, trailing slashes)

| Method & path | Purpose |
|---|---|
| `GET auth/csrf/` · `POST auth/login/` · `POST auth/logout/` · `GET auth/me/` | Session login; `me` returns user, role and business |
| `GET today/` | `overdue`, `callbacks`, `arriving`, `upcoming`, `done_today`, `recent` (computed from dates, no task queue) |
| `GET/POST customers/` · `GET/PATCH/DELETE customers/{id}/` | List (`search`, `filter`, `page`), create with nested `vehicles`, detail, update, delete |
| `GET customers/{id}/history/` · `GET customers/{id}/export/` · `GET customers/export/` | Timeline; privacy export (one / all) |
| `GET customers/check-duplicate/?phone=&registration_number=` | Live duplicate warnings on the form |
| `GET vehicles/?search=` · `POST vehicles/` · `PATCH schedules/{id}/` | Vehicle picker, add vehicle, edit interval / next due date |
| `GET cycles/{id}/` · `POST cycles/{id}/followups/` | Cycle with attempts; record a result |
| `GET job-cards/?status=&search=&page=` · `GET job-cards/counts/` | Board columns and counts |
| `POST job-cards/` · `GET/PATCH job-cards/{id}/` · `POST job-cards/{id}/complete/` | Open (links the open cycle), edit/start/cancel, complete in one transaction |
| `GET reports/monthly/?month=YYYY-MM` | Totals, previous month, daily, results, staff, records (owner only) |
| `GET/PATCH settings/` · `GET/POST staff/` · `PATCH staff/{id}/` | Garage settings and team (owner only for writes) |
| `GET imports/template/` · `POST imports/preview/` (multipart `file`) · `POST imports/{id}/commit/` | Import wizard |

The exact request and response shapes are the TypeScript interfaces in `src/lib/api/types.ts`.
The mock handlers in `src/mocks/handlers.ts` show one working implementation of each endpoint.
