import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import StrieveGridBadge from "../components/StrieveGridBadge";

const UPDATED_DATE = "December 31, 2026";

export default function PrivacyPolicy() {
  return (
    <main className="min-h-[calc(100vh-120px)] bg-black px-5 py-12 text-white sm:py-20">
      <article className="mx-auto max-w-3xl space-y-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 transition hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to CinePass
        </Link>

        <header className="border-b border-white/10 pb-7">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#ff233d]">
            <ShieldCheck className="h-4 w-4" /> Legal
          </p>
          <h1 className="mt-3 text-4xl font-black sm:text-5xl">Privacy Policy</h1>
          <p className="mt-3 text-xs text-zinc-500">Last updated: {UPDATED_DATE}</p>
          <p className="mt-4 text-sm leading-6 text-zinc-400 sm:text-base">
            CinePass (a Strieve Grid product, available at{" "}
            <a href="https://cinepass.shop/" className="text-zinc-200 underline underline-offset-4 hover:text-[#ff5368]">
              cinepass.shop
            </a>{" "}
            and on iOS and Android) respects your privacy. This policy explains what information we collect, why we use it, and how you can delete your account.
          </p>
        </header>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">1. Information We Collect</h2>
          <ul className="list-disc space-y-2 pl-5 text-zinc-400">
            <li>
              <strong className="text-zinc-200">Account information:</strong> When you sign in with Google (or Sign in with Apple on iOS), we receive your name, email address, and provider account identifier via Supabase Auth.
            </li>
            <li>
              <strong className="text-zinc-200">Booking information:</strong> Movie title, theatre venue, show date and time, selected seats, attendee name you enter at checkout, payment status and reference ID, a unique M-Ticket QR token, and entry scan timestamp.
            </li>
            <li>
              <strong className="text-zinc-200">Device &amp; camera access:</strong> On mobile devices, session tokens are stored securely using encrypted OS storage. Camera permission is used solely for authorized staff to scan M-Ticket QR codes at theatre entry; no photos or video are recorded or uploaded.
            </li>
            <li>
              <strong className="text-zinc-200">Basic usage metrics:</strong> On the web app, privacy-focused performance and traffic metrics are collected via Vercel Analytics and Speed Insights.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">2. How We Use Your Information</h2>
          <ul className="list-disc space-y-2 pl-5 text-zinc-400">
            <li>Authenticate your account and keep your M-Tickets synced across web and mobile.</li>
            <li>Reserve seats, prevent double-booking, process ticket payments, and verify payment completion.</li>
            <li>Send transactional booking confirmation emails and generate one-time entry QR passes.</li>
            <li>Provide customer support and resolve payment or entry issues.</li>
          </ul>
          <p className="text-zinc-400">
            We <strong className="text-zinc-200">do not</strong> sell your personal information, serve third-party advertising, or share your Google user data for ad targeting.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">3. Service Providers We Rely On</h2>
          <ul className="list-disc space-y-2 pl-5 text-zinc-400">
            <li><strong className="text-zinc-200">Supabase</strong> — authentication, database hosting, real-time updates, and serverless Edge Functions.</li>
            <li><strong className="text-zinc-200">Razorpay</strong> — secure payment processing. CinePass never collects or stores your card numbers, CVV, UPI PIN, or banking passwords.</li>
            <li><strong className="text-zinc-200">Resend</strong> — transactional booking confirmation email delivery.</li>
            <li><strong className="text-zinc-200">Vercel</strong> — website hosting and web performance metrics.</li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">4. Data Retention &amp; Account Deletion</h2>
          <p className="text-zinc-400">
            We retain your account and confirmed booking records so you can view your M-Tickets and for box-office reconciliation. You can permanently delete your CinePass account at any time from{" "}
            <strong className="text-zinc-200">Account → Delete Account</strong> inside the CinePass mobile app, or by emailing{" "}
            <a href="mailto:sgfilms0707@gmail.com" className="text-[#ff5368] underline underline-offset-4">
              sgfilms0707@gmail.com
            </a>
            . Deleting your account removes pending seat holds, deletes your authentication profile, and anonymizes personal details on past confirmed bookings while preserving non-personal seat and revenue totals.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">5. Security</h2>
          <p className="text-zinc-400">
            All traffic is encrypted over HTTPS. Database access is restricted with Row Level Security (RLS), payments are verified server-side via Razorpay webhooks and API checks, and mobile login tokens are stored in encrypted device storage.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-7 text-zinc-300">
          <h2 className="text-lg font-bold text-white">6. Contact Us</h2>
          <p className="text-zinc-400">
            For privacy questions, data access requests, or account deletion help, contact the CinePass team:
          </p>
          <a
            href="mailto:sgfilms0707@gmail.com"
            className="inline-flex items-center gap-2 border border-white/15 bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:border-[#ff233d]/60 hover:text-[#ff5368]"
          >
            <Mail className="h-4 w-4 text-[#ff233d]" /> sgfilms0707@gmail.com
          </a>
          <p className="text-xs text-zinc-500">
            See also our{" "}
            <Link to="/terms" className="text-zinc-300 underline underline-offset-4 hover:text-[#ff5368]">
              Terms &amp; Conditions
            </Link>{" "}
            and{" "}
            <Link to="/contact" className="text-zinc-300 underline underline-offset-4 hover:text-[#ff5368]">
              Contact page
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
