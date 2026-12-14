import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Ticket,
  Calendar,
  Clock,
  MapPin,
  QrCode,
  Lock,
  AlertCircle,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { MOVIES } from "../data/mockdata";
import { QRCodeSVG } from "qrcode.react";

export default function MyBookings({ user }) {
  const [myTickets, setMyTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const [paymentBanner, setPaymentBanner] = useState(null);
  const [paymentBookingId, setPaymentBookingId] = useState(null);
  const [paymentUrl, setPaymentUrl] = useState(null);
  const [cancellingPayment, setCancellingPayment] = useState(false);

  const clearPendingPayment = (bookingId) => {
    const stored = JSON.parse(localStorage.getItem("cinepass_pending_booking") || "null");
    if (stored?.bookingId === bookingId) localStorage.removeItem("cinepass_pending_booking");
    setPaymentBookingId(null);
    setPaymentUrl(null);
  };

  const cancelPendingPayment = async () => {
    if (!paymentBookingId || cancellingPayment) return;
    setCancellingPayment(true);
    const { data, error } = await supabase.functions.invoke("cancel-payment", { body: { bookingId: paymentBookingId } });
    setCancellingPayment(false);
    if (error) {
      setPaymentBanner({ type: "error", message: error.message || "Could not cancel checkout. Seats remain held for safety." });
      return;
    }
    if (data?.status === "paid") {
      setPaymentBanner({ type: "pending", message: "Razorpay reports this payment as paid. We’re confirming your ticket now." });
      return;
    }
    clearPendingPayment(paymentBookingId);
    setPaymentBanner({ type: "cancelled", message: "Checkout cancelled. Your held seats have been released." });
  };

  useEffect(() => {
    const callbackBookingId = searchParams.get("booking_id");
    const pendingRaw = localStorage.getItem("cinepass_pending_booking");
    let storedBookingId = null;
    let storedPaymentUrl = null;
    try {
      const pending = JSON.parse(pendingRaw || "null");
      storedBookingId = pending?.bookingId || null;
      const candidate = typeof pending?.paymentUrl === "string" ? new URL(pending.paymentUrl) : null;
      if (candidate?.protocol === "https:" && (candidate.hostname === "rzp.io" || candidate.hostname === "razorpay.com" || candidate.hostname.endsWith(".razorpay.com"))) {
        storedPaymentUrl = candidate.href;
      }
    } catch {
      localStorage.removeItem("cinepass_pending_booking");
    }
    const bookingId = callbackBookingId || storedBookingId;
    if (bookingId) {
      queueMicrotask(() => {
        setPaymentBookingId(bookingId);
        setPaymentUrl(storedPaymentUrl);
        setPaymentBanner({
          type: "pending",
          message: "Payment isn’t confirmed yet. You can retry checkout or cancel it to release your seats. If you leave it, the hold expires automatically after 25 minutes.",
        });
      });
    }
    if (callbackBookingId) setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let retryTimer;
    let active = true;
    let fetching = false;
    const lastVerificationAt = new Map();

    const fetchUserTickets = async (showLoader = false) => {
      if (!user) {
        setMyTickets([]);
        setLoading(false);
        return;
      }
      if (fetching) return;
      fetching = true;

      if (showLoader) setLoading(true);
      const recentCutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
      const { data: pendingBookings } = await supabase
        .from("bookings")
        .select("booking_id")
        .eq("user_id", user.id)
        .eq("status", "pending")
        .gte("created_at", recentCutoff)
        .order("created_at", { ascending: false })
        .limit(5);

      const pendingIds = [...new Set([
        paymentBookingId,
        ...(pendingBookings || []).map((booking) => booking.booking_id),
      ].filter(Boolean))];
      const toVerify = pendingIds.filter((id) => Date.now() - (lastVerificationAt.get(id) || 0) >= 30000);
      const verificationResults = await Promise.all(toVerify.map(async (bookingId) => {
        lastVerificationAt.set(bookingId, Date.now());
        const { data, error } = await supabase.functions.invoke("verify-payment", { body: { bookingId } });
        return { bookingId, status: error ? null : data?.status, error };
      }));

      const confirmedByCheck = verificationResults.find((result) => result.status === "confirmed");
      const releasedByCheck = verificationResults.find((result) => ["released", "expired", "cancelled"].includes(result.status));
      const { data, error } = await supabase
        .from("bookings")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "confirmed")
        .order("created_at", { ascending: false });

      if (active && !error && data) {
        const grouped = Object.values(
          data.reduce((acc, row) => {
            if (!acc[row.booking_id]) {
              const matchedMovie = MOVIES.find(
                (m) => m.title === row.movie_title
              );
              acc[row.booking_id] = {
                id: row.booking_id,
                movieTitle: row.movie_title,
                poster: matchedMovie?.poster || "/posters/CODE 2000 3000.jpg",
                theaterName: row.theater_name,
                date: row.show_date,
                time: row.show_time,
                seats: [],
                totalAmount: 0,
                customerName: row.customer_name || user.email || "Guest",
                customerPhone: "",
                paymentId: row.payment_id,
              };
            }
            acc[row.booking_id].seats.push({ label: row.seat, token: row.ticket_token, scannedAt: row.scanned_at });
            acc[row.booking_id].totalAmount += Number(row.price || 0);
            return acc;
          }, {})
        );
        setMyTickets(grouped);
        const callbackConfirmed = paymentBookingId && data.some((row) => row.booking_id === paymentBookingId);
        if (confirmedByCheck || callbackConfirmed) {
          const confirmedId = confirmedByCheck?.bookingId || paymentBookingId;
          setPaymentBanner({ type: "success", message: "Payment confirmed. Your M-Ticket is ready." });
          if (paymentBookingId === confirmedId) clearPendingPayment(confirmedId);
        } else if (releasedByCheck && paymentBookingId === releasedByCheck.bookingId) {
          const message = releasedByCheck.status === "expired"
            ? "The payment link expired. Your held seats have been released."
            : releasedByCheck.status === "cancelled"
              ? "Checkout was cancelled. Your held seats have been released."
              : "This checkout is no longer active. Your held seats have been released.";
          setPaymentBanner({ type: "cancelled", message });
          clearPendingPayment(releasedByCheck.bookingId);
        }
      }
      if (active) setLoading(false);
      fetching = false;
    };

    fetchUserTickets(true);

    retryTimer = setInterval(() => {
      if (document.visibilityState === "visible") fetchUserTickets();
      }, 5000);

    return () => {
      active = false;
      if (retryTimer) clearInterval(retryTimer);
    };
  }, [user, paymentBookingId]);

  if (!user) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center px-4 text-center">
        <div className="w-14 h-14 rounded-2xl bg-rose-600/15 border border-rose-500/30 flex items-center justify-center text-rose-500 mb-4">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-extrabold">Sign In to View Your Tickets</h2>
        <p className="text-sm text-zinc-400 max-w-md mt-2">
          Your M-Tickets are securely linked to your account so no one else can view your bookings.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white py-7 px-3 sm:px-4 sm:py-10">
      <div className="max-w-4xl mx-auto">
        {paymentBanner && (
          <div
            className={`mb-6 rounded-xl border px-4 py-3 text-sm flex flex-wrap items-center gap-2.5 ${
              paymentBanner.type === "success"
                ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-300"
                : paymentBanner.type === "cancelled"
                  ? "bg-zinc-900 border-zinc-700 text-zinc-300"
                  : paymentBanner.type === "error"
                    ? "bg-rose-950/60 border-rose-500/40 text-rose-300"
                    : "bg-amber-950/60 border-amber-500/40 text-amber-300"
            }`}
          >
            <AlertCircle className="w-5 h-5 shrink-0 text-amber-400" />
            <span className="min-w-0 flex-1">{paymentBanner.message}</span>
            {paymentBanner.type === "pending" && paymentBookingId && (
              <div className="flex w-full flex-wrap gap-2 pt-1 sm:w-auto sm:pt-0">
                {paymentUrl && <button type="button" onClick={() => window.location.assign(paymentUrl)} className="min-h-10 rounded-lg border border-amber-500/40 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/10">Retry payment</button>}
                <button type="button" onClick={cancelPendingPayment} disabled={cancellingPayment} className="min-h-10 rounded-lg bg-zinc-800 px-3 text-xs font-semibold text-white hover:bg-zinc-700 disabled:opacity-60">{cancellingPayment ? "Cancelling…" : "Cancel checkout & release seats"}</button>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2.5">
              <Ticket className="w-6 h-6 text-rose-500" />
              My M-Tickets
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              Showing bookings only for{" "}
              <span className="text-zinc-200">{user.email}</span>
            </p>
          </div>
          <span className="text-xs bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-full text-zinc-300">
            {myTickets.length} {myTickets.length === 1 ? "Booking" : "Bookings"}
          </span>
        </div>

        {loading ? (
          <p className="text-sm text-zinc-400">Loading your tickets...</p>
        ) : myTickets.length === 0 ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-10 text-center">
            <p className="text-zinc-300 font-semibold">
              No tickets booked under this account yet.
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Select a showtime for C.O.D.E to book your seats!
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {myTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden flex flex-col sm:flex-row shadow-xl"
              >
                <img
                  src={ticket.poster}
                  alt={ticket.movieTitle}
                  className="w-full sm:w-36 h-48 sm:h-auto object-cover"
                />
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                        Confirmed M-Ticket
                      </span>
                      <h2 className="text-xl font-extrabold text-white mt-0.5">
                        {ticket.movieTitle}
                      </h2>
                      <p className="text-xs text-zinc-400 flex items-center gap-1 mt-1">
                        <MapPin className="w-3.5 h-3.5 text-rose-500" />
                        {ticket.theaterName}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] text-zinc-500 block">
                        Booking ID
                      </span>
                      <span className="max-w-full break-all text-xs sm:text-sm font-mono font-bold text-zinc-200">
                        {ticket.id}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-zinc-950 border border-zinc-800/80 rounded-xl p-3 text-xs">
                    <div>
                      <span className="text-zinc-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> Date
                      </span>
                      <p className="font-semibold text-zinc-200 mt-0.5">
                        {ticket.date}
                      </p>
                    </div>
                    <div>
                      <span className="text-zinc-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Showtime
                      </span>
                      <p className="font-semibold text-zinc-200 mt-0.5">
                        {ticket.time}
                      </p>
                    </div>
                    <div>
                      <span className="text-zinc-500">
                        Seats ({ticket.seats.length})
                      </span>
                      <p className="font-bold text-rose-400 mt-0.5">
                        {ticket.seats.map((seat) => seat.label).sort().join(", ")}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    {ticket.seats.map((seat) => (
                      <div key={seat.label} className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-white p-2.5 text-zinc-950">
                        {seat.token ? <QRCodeSVG value={seat.token} size={88} level="M" includeMargin /> : <QrCode className="m-5 h-8 w-8" />}
                        <div className="pr-2">
                          <p className="text-[10px] font-bold uppercase tracking-wide">Seat {seat.label}</p>
                          <p className="mt-1 text-[10px] text-zinc-600">{seat.scannedAt ? "Scanned" : "Show this QR at entry"}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
                    <span>
                      Attendee:{" "}
                      <strong className="text-zinc-200">
                        {ticket.customerName}
                      </strong>{" "}
                      {ticket.customerPhone ? `(${ticket.customerPhone})` : ""}
                    </span>
                    <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                      <QrCode className="w-4 h-4" /> Paid ₹{ticket.totalAmount}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
