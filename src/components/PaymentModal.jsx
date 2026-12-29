import { useState } from "react";
import { X, ShieldCheck, Ticket, Loader2 } from "lucide-react";
import { supabase } from "../supabaseClient";

export default function PaymentModal({
  isOpen,
  onClose,
  bookingSummary,
  user,
  onPaymentStarted,
}) {
  const [loading, setLoading] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  if (!isOpen || !bookingSummary) return null;

  const {
    movieTitle,
    theaterName,
    date,
    dateLabel,
    time,
    showId,
    seats,
    baseAmount,
    customerName,
  } = bookingSummary;

  const startCheckout = async () => {
    if (!termsAccepted) return;
    if (!user) {
      alert("Sign in with Google to continue.");
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("create-booking", {
      body: {
        movieTitle,
        theaterName,
        showDate: date,
        showTime: time,
        showId,
        seats,
        customerName,
      },
    });

    if (error || !data?.shortUrl) {
      setLoading(false);
      alert(data?.error || error?.message || "Could not start a secure checkout.");
      return;
    }

    localStorage.setItem("cinepass_pending_booking", JSON.stringify({ bookingId: data.bookingId }));
    sessionStorage.setItem("cinepass_payment_redirect", data.bookingId);
    setTermsAccepted(false);
    onPaymentStarted?.();
    window.location.assign(data.shortUrl);
  };

  const closeModal = () => {
    setTermsAccepted(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-h-[90dvh] overflow-y-auto bg-zinc-950 border border-white/15 rounded-2xl max-w-md w-full p-5 sm:p-6 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2">
            <Ticket className="w-5 h-5 text-[#DC1C24]" />
            <h2 className="font-bold text-lg">Confirm Booking</h2>
          </div>
          <button type="button" onClick={closeModal} disabled={loading} className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-5 space-y-3 text-sm">
          <div className="flex justify-between"><span className="text-zinc-400">Movie</span><span className="font-semibold">{movieTitle}</span></div>
          <div className="flex justify-between"><span className="text-zinc-400">Venue</span><span className="font-semibold text-right">{theaterName}</span></div>
          <div className="flex justify-between"><span className="text-zinc-400">Showtime</span><span className="font-semibold">{dateLabel || date} • {time}</span></div>
          <div className="flex justify-between"><span className="text-zinc-400">Seats ({seats.length})</span><span className="font-bold text-[#EF232C]">{seats.join(", ")}</span></div>
          <div className="flex justify-between"><span className="text-zinc-400">Attendee</span><span className="font-medium">{customerName}</span></div>
          <div className="border-t border-white/10 pt-3 mt-3 flex justify-between text-base font-extrabold">
            <span>Total Payable</span><span className="text-[#EF232C]">₹{baseAmount}</span>
          </div>
        </div>

        <div className="mb-4 rounded-xl border border-white/10 bg-black/50 p-3">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-5 text-zinc-200">
            <input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#DC1C24]" />
            <span>I have read and agree to the booking terms and refund policy.</span>
          </label>
          <details className="mt-2 pl-[26px] text-xs text-zinc-400">
            <summary className="w-fit cursor-pointer text-[#ff5368] underline underline-offset-2">Read terms and conditions</summary>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 leading-5">
              <li>Tickets are non-refundable for customer cancellations, change of plans, incorrect selections, late arrival, or no-shows, except where a refund is required by law or announced by the event organiser.</li>
              <li>Please verify the movie, theatre, show date, time, and seats before paying. Changes after payment are subject to the organiser’s policy and availability.</li>
              <li>Your M-Ticket QR code is valid for one entry only (covering all seats in this booking). A used, copied, altered, or invalid QR code will not admit anyone again.</li>
              <li>Your booking is confirmed only after payment is verified. If money is deducted but no ticket appears, keep the Razorpay payment reference and contact CinePass support before paying again.</li>
              <li>The theatre’s entry, age, and safety rules apply to all attendees.</li>
            </ul>
          </details>
        </div>

        <button type="button" disabled={loading || !termsAccepted} onClick={startCheckout} className="w-full bg-[#DC1C24] hover:bg-[#EF232C] disabled:cursor-not-allowed disabled:opacity-50 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-[#DC1C24]/25 transition cursor-pointer">
          {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Securing seats...</> : <><ShieldCheck className="w-4 h-4" /> Continue to secure payment</>}
        </button>
        <p className="text-[11px] text-zinc-500 text-center mt-3">Your seats are held for 25 minutes after checkout starts.</p>
      </div>
    </div>
  );
}
