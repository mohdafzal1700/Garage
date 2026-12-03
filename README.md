# Garage Follow-up

A web app for garages that remembers when each customer's service is due, helps the
front desk follow up (by call, WhatsApp or an automated voice call), and shows who came back.

> **Demo mode.** The app runs entirely in the browser with fictional sample data. No real
> WhatsApp message is sent and no real phone call is placed. It is built to talk to a Django
> REST backend later without changing any screen.

## Run it

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Sign in with a demo account (one-tap buttons on the login page):

| Account | Username | Password | Sees |
|---|---|---|---|
| Owner (Suresh Menon) | `owner` | `demo123` | Everything, including Reports and Settings |
| Front desk (Anjali Nair) | `staff` | `demo123` | Today, Customers, Job cards, WhatsApp, Voice calls |

Other scripts: `npm run build` (type-check and production build), `npm run preview`, `npm run lint`.

## What is in it

| Screen | What it does |
|---|---|
| **Today** | Overdue, callbacks, arriving today and due soon. Progress, a 7-day outlook, today's log. Cards show the latest WhatsApp and voice-call status. |
| **Follow-up panel** | Booked, call later, no answer, not due yet, went elsewhere, with dates and reasons. |
| **Customers** | Search, filters, customer page with vehicles, service ring, history, WhatsApp messages and "do not contact". |
| **Job cards** | Board and tabs: open, start, complete, cancel. Completing a periodic service proposes the next due date. |
| **WhatsApp** | Send one message, send to a group, event rules (reminder, thank-you, missed booking, no-reply call task), history, reply inbox, templates (utility or marketing, English and Malayalam) and connection settings. Free tap-to-send mode and a simulated automatic mode. |
| **Voice calls** | One-way automated reminder calls: pick a group and a script, the customer presses 1 to book or 9 to stop. Call log, scripts, phone setup, calling hours, retry, and a WhatsApp message for unanswered calls. |
| **Reports** (owner) | Followed up, booked, came in and billed, per-day chart, WhatsApp results, staff and CSV export. |
| **Settings** (owner) | Garage details, team, follow-up rules, reminder wording, CSV import, data and privacy. |

Also: `Ctrl K` command palette, phone-first layout with bottom navigation, optimistic updates,
and an offline banner.

## How it is built

- **React 19, TypeScript, Vite**, Tailwind CSS 4, Radix UI, TanStack Query, React Router.
- **In-browser demo backend** in `src/mocks`: it answers every `/api/*` request, keeps data in the
  browser's local storage, and applies the follow-up rules (`rules.ts`), WhatsApp logic
  (`whatsapp.ts`) and voice-call logic (`voice.ts`). WhatsApp delivery and call outcomes are
  simulated and unfold over a few seconds.
- **API contract** in `src/lib/api` (`types.ts`, `endpoints.ts`): snake_case fields that match
  Django REST serializers one to one.

```
frontend/src
  pages/        one file per screen
  features/     screen parts: followup, jobcards, whatsapp, voice, reports, settings
  components/   layout and UI building blocks
  queries/      data hooks (TanStack Query)
  lib/api/      API types and endpoints
  mocks/        the demo backend and sample data
```

To reset the demo data, use the reset option in the account menu, or clear the site's local storage.

## Before using it with real customers

- The Malayalam message text has not been reviewed by a native speaker.
- Message and call prices shown are planning estimates. Confirm current rates with your
  WhatsApp and phone providers.
- Only message or call existing customers who have agreed to it, keep to calling hours, and honour
  opt-outs (the app records "STOP" replies and the 9 key as "do not contact").
