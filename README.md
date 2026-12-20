# CinePass

CinePass is a mobile-friendly movie ticket booking site built with React, Vite, and Supabase. Customers can browse active screenings, choose seats, pay through Razorpay, and access their M-Tickets. Authorized admins can manage shows and ticket prices, block seats, record cash bookings, review bookings, and scan tickets at entry.

## Features

- Live movie screenings, showtimes, and ticket prices from Supabase
- Google sign-in and customer booking history
- Seat selection and Razorpay payment links
- Payment confirmation and M-Ticket QR codes
- Admin show scheduling, booking windows, manual seat blocks, and cash bookings
- Admin booking search, pagination, CSV export, and ticket scanning
- Vercel Analytics and Speed Insights

## Requirements

- Node.js and npm
- A Supabase project configured for CinePass

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env.local` file in the project root:

   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
   ```

   These values are used by the browser client. Keep service-role keys, Razorpay secrets, webhook secrets, and email-provider keys out of `VITE_` variables and out of the frontend.

3. Start the development server:

   ```bash
   npm run dev
   ```

Vite prints the local URL in the terminal.

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Vite development server |
| `npm run build` | Create a production build in `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint |

## Supabase setup

The frontend reads live screening and ticket pricing data from Supabase. Database migrations are in [`supabase/migrations`](supabase/migrations). Apply pending migrations to the correct project before deploying related application changes. The `shows` and `ticket_pricing` tables must be included in the `supabase_realtime` publication for live admin and schedule updates.

The booking and ticket flows also use Supabase Edge Functions in [`supabase/functions`](supabase/functions), including payment creation and verification, payment cancellation, Razorpay webhook handling, admin cash booking, and ticket scanning. Deploy functions and configure their required secrets in Supabase project settings. Do not put server secrets in this repository or in frontend environment variables.

## Deployment

The frontend is configured for Vercel. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the Vercel project environment variables, then deploy. Configure Google OAuth redirect URLs and Edge Function secrets in their respective Supabase and provider dashboards.

## Project layout

```text
src/
  components/       Shared UI, navigation, payment, and ticket scanner
  data/             Local editorial artwork and metadata for C.O.D.E
  pages/            Home, movie details, seat selection, bookings, and admin
  utils/            Show schedule helpers
  supabaseClient.js Supabase browser client
supabase/
  functions/        Server-side booking and ticket operations
  migrations/       Database schema and policy changes
```
