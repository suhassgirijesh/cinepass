import { ArrowLeft, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import StrieveGridBadge from "../components/StrieveGridBadge";

const UPDATED_DATE = "December 31, 2026";

export default function Terms() {
  return (
    <main className="min-h-[calc(100vh-120px)] bg-black px-5 py-12 text-white sm:py-20">
      <article className="mx-auto max-w-3xl space-y-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 transition hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to CinePass
        </Link>

        <header className="border-b border-white/10 pb-7">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#ff233d]">
            <FileText className="h-4 w-4" /> Legal
          </p>
          <h1 className="mt-3 text-4xl font-black sm:text-5xl">Terms &amp; Conditions</h1>
          <p className="mt-3 text-xs text-zinc-500">Last updated: {UPDATED_DATE}</p>
          <p className="mt-4 text-sm leading-6 text-zinc-400 sm:text-base">
            By using CinePass (web, iOS, or Android) to browse screenings or book tickets, you agree to the terms below.
          </p>
        </header>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">1. Accounts &amp; Booking</h2>
          <ul className="list-disc space-y-2 pl-5 text-zinc-400">
            <li>Booking requires signing in with a valid Google account (or Apple account on iOS).</li>
            <li>Seats selected during checkout are held temporarily for up to 25 minutes while payment completes. Unpaid or abandoned holds are cancelled and released automatically.</li>
            <li>Please verify the movie, theatre, show date, time, and seats before completing payment.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">2. Payments &amp; Confirmation</h2>
          <ul className="list-disc space-y-2 pl-5 text-zinc-400">
            <li>Online payments are processed securely by Razorpay. A booking is confirmed only after payment is verified server-side.</li>
            <li>If money is deducted but no M-Ticket appears under <strong className="text-zinc-200">My Tickets</strong>, wait a moment, refresh, and contact support with your Razorpay payment reference before paying again.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">3. Cancellations &amp; Refunds</h2>
          <p className="text-zinc-400">
            Confirmed tickets are non-refundable for customer cancellations, change of plans, incorrect selections, late arrival, or no-shows, except where a refund is required by law or announced by the event organiser. Changes after payment are subject to organiser policy and seat availability.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">4. M-Ticket QR Code &amp; Venue Entry</h2>
          <ul className="list-disc space-y-2 pl-5 text-zinc-400">
            <li>Each confirmed booking receives one shared M-Ticket QR code covering all seats in that purchase.</li>
            <li>The QR code is valid for one entry scan only. A used, copied, altered, or invalid QR code will not admit anyone again.</li>
            <li>The theatre’s entry, age certification, and safety rules apply to all attendees.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">5. Changes to Showtimes &amp; Pricing</h2>
          <p className="text-zinc-400">
            Showtimes, seat availability, and ticket prices may change. The current price and schedule displayed on CinePass at checkout govern new bookings.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">6. Contact</h2>
          <p className="text-zinc-400">
            Questions about a booking or these terms? Reach us at{" "}
            <a href="mailto:sgfilms0707@gmail.com" className="text-[#ff5368] underline underline-offset-4">
              sgfilms0707@gmail.com
            </a>{" "}
            or visit our{" "}
            <Link to="/contact" className="text-zinc-300 underline underline-offset-4 hover:text-[#ff5368]">
              Contact page
            </Link>
            . Please also review our{" "}
            <Link to="/privacy" className="text-zinc-300 underline underline-offset-4 hover:text-[#ff5368]">
              Privacy Policy
            </Link>
            .
          </p>
        </section>

        <div className="flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-7 sm:flex-row sm:items-center">
          <p className="text-xs text-zinc-500">CinePass is a Strieve Grid product.</p>
          <StrieveGridBadge compact />
        </div>
      </article>
    </main>
  );
}
