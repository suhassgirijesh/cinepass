import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import StrieveGridBadge from "../components/StrieveGridBadge";

const UPDATED_DATE = "December 31, 2026";

const sections = [
  {
    title: "1. Who we are",
    body: [
      "CinePass (https://cinepass.shop) is a movie ticketing platform operated as a Strieve Grid product for screenings in Bengaluru.",
      "If you have any questions about this Privacy Policy or your personal data, email us at sgfilms0707@gmail.com.",
    ],
  },
  {
    title: "2. Information we collect",
    body: [
      "When you sign in with Google, we receive your Google email address, display name, and account identifier through Supabase Auth (using only the openid, email, and profile scopes).",
      "When you book tickets, we store your attendee name, email address, movie and show details, selected seats, booking ID, payment method, payment reference ID (from Razorpay or cash record), QR ticket token, and ticket check-in timestamp.",
      "We do not store your credit/debit card numbers, UPI PINs, or banking passwords — online payments are handled directly by Razorpay.",
      "Authorized admins and temporary ticket scanners may use their device camera inside the scanner screen to read ticket QR codes. Camera frames are processed on the device only and are not recorded or uploaded.",
    ],
  },
  {
    title: "3. How we use your information",
    body: [
      "To authenticate your account and display your confirmed M-Tickets under My Tickets.",
      "To reserve seats, process and verify ticket payments, and prevent duplicate ticket entry at the venue.",
      "To send booking confirmation emails and respond to customer support requests.",
      "To manage authorized admin and time-limited ticket-scanner access.",
      "We do not sell, rent, or use your Google account data for advertising or unrelated profiling. Our use of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.",
    ],
  },
  {
    title: "4. Service providers we use",
    body: [
      "We share only the data necessary with trusted infrastructure providers to operate CinePass: Supabase (authentication, database, and backend functions), Razorpay (online payment processing), Resend (transactional ticket emails), and Vercel (website hosting and performance analytics).",
    ],
  },
  {
    title: "5. Data retention & deletion",
    body: [
      "We keep booking and account records for as long as needed to operate screenings, honor tickets, resolve disputes, and meet legal or accounting obligations.",
      "You can request access to, correction of, or deletion of your personal data by emailing sgfilms0707@gmail.com from your registered email address.",
    ],
  },
  {
    title: "6. Changes to this policy",
    body: [
      "We may update this Privacy Policy as CinePass evolves. Any changes will be posted on this page with an updated effective date.",
    ],
  },
];

export default function Privacy() {
  return (
    <main className="min-h-[calc(100vh-120px)] bg-black px-5 py-12 text-white sm:py-20">
      <article className="mx-auto max-w-3xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 transition hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to CinePass
        </Link>

        <header className="mt-10 border-b border-white/10 pb-7">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#ff233d]">Legal</p>
          <h1 className="mt-3 text-4xl font-black sm:text-5xl">Privacy Policy</h1>
          <p className="mt-3 text-xs text-zinc-500">Last updated: {UPDATED_DATE}</p>
        </header>

        <div className="mt-8 space-y-8 text-sm leading-7 text-zinc-300">
          {sections.map((section) => (
            <section key={section.title} className="space-y-3">
              <h2 className="text-lg font-bold text-white">{section.title}</h2>
              {section.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </section>
          ))}
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border border-white/10 bg-zinc-950 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">Contact</p>
            <p className="mt-1 text-sm text-zinc-300">
              Questions about privacy?{" "}
              <a href="mailto:sgfilms0707@gmail.com" className="font-semibold text-[#ff5368] hover:underline">
                sgfilms0707@gmail.com
              </a>{" "}
              or visit our{" "}
              <Link to="/contact" className="font-semibold text-white hover:underline">
                Contact page
              </Link>
              .
            </p>
          </div>
          <StrieveGridBadge />
        </div>
      </article>
    </main>
  );
}
