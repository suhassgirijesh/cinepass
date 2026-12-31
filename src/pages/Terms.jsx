import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import StrieveGridBadge from "../components/StrieveGridBadge";

const UPDATED_DATE = "December 31, 2026";

const sections = [
  {
    title: "1. Acceptance of terms",
    body: [
      "By accessing CinePass (https://cinepass.shop) or booking a movie ticket through the site, you agree to these Terms & Conditions and our Privacy Policy.",
    ],
  },
  {
    title: "2. Account & Google sign-in",
    body: [
      "You sign in using your Google account to reserve seats and view your M-Tickets. You are responsible for keeping access to your Google account secure.",
      "Please ensure you book with the email address you intend to use at entry, as confirmed tickets (including cash bookings) are linked to that account.",
    ],
  },
  {
    title: "3. Seat holds, pricing & payments",
    body: [
      "Selected seats are held temporarily during checkout and are released automatically if payment is not completed before the hold expires.",
      "Ticket prices shown at checkout apply to new bookings. Online payments are processed by Razorpay; cash bookings may be issued directly by CinePass organizers.",
    ],
  },
  {
    title: "4. M-Tickets & venue entry",
    body: [
      "Each confirmed booking generates one shared QR M-Ticket covering all seats in that order. Present the QR code once at the venue gate for entry.",
      "M-Tickets are valid for single check-in only. Duplicate or already-scanned QR codes will be rejected at entry.",
    ],
  },
  {
    title: "5. Cancellations & schedule changes",
    body: [
      "For booking issues, cancellations, or refund requests, contact the CinePass team at sgfilms0707@gmail.com or via the Contact page with your Booking ID.",
      "If a screening is cancelled or rescheduled by the organizer, affected ticket holders will be contacted with next steps.",
    ],
  },
  {
    title: "6. Acceptable use",
    body: [
      "You agree not to misuse the platform, attempt unauthorized access to admin or ticket-scanning functions, scrape data, or interfere with seat availability and payment flows.",
    ],
  },
  {
    title: "7. Governing law",
    body: [
      "These terms are governed by the laws of India. CinePass is a Strieve Grid product.",
    ],
  },
];

export default function Terms() {
  return (
    <main className="min-h-[calc(100vh-120px)] bg-black px-5 py-12 text-white sm:py-20">
      <article className="mx-auto max-w-3xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 transition hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to CinePass
        </Link>

        <header className="mt-10 border-b border-white/10 pb-7">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#ff233d]">Legal</p>
          <h1 className="mt-3 text-4xl font-black sm:text-5xl">Terms &amp; Conditions</h1>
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
            <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">Need help?</p>
            <p className="mt-1 text-sm text-zinc-300">
              Review our{" "}
              <Link to="/privacy" className="font-semibold text-white hover:underline">
                Privacy Policy
              </Link>{" "}
              or reach us on the{" "}
              <Link to="/contact" className="font-semibold text-[#ff5368] hover:underline">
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
