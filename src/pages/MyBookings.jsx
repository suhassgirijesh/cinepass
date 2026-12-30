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
  Maximize2,
  X,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { MOVIE_EDITORIAL } from "../data/mockdata";
import { compareSeats } from "../utils/seatBlocks";
import { QRCodeSVG } from "qrcode.react";
import LazyImage from "../components/LazyImage";
import { MyBookingsSkeleton } from "../components/Skeletons";

export default function MyBookings({ user }) {
  const [myTickets, setMyTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const [paymentBanner, setPaymentBanner] = useState(null);
  const [paymentBookingId, setPaymentBookingId] = useState(null);
  const [expandedTicket, setExpandedTicket] = useState(null);

  useEffect(() => {
    if (!expandedTicket) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setExpandedTicket(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [expandedTicket]);

  const activeExpandedTicket = expandedTicket
    ? myTickets.find((item) => item.id === expandedTicket.id) || expandedTicket
    : null;

  const clearPendingPayment = (bookingId) => {
    const stored = JSON.parse(localStorage.getItem("cinepass_pending_booking") || "null");
    if (stored?.bookingId === bookingId) localStorage.removeItem("cinepass_pending_booking");
    setPaymentBookingId(null);
  };

  useEffect(() => {
    const callbackBookingId = searchParams.get("booking_id");
    const pendingRaw = localStorage.getItem("cinepass_pending_booking");
    let storedBookingId = null;
    try {
      storedBookingId = JSON.parse(pendingRaw || "null")?.bookingId || null;
    } catch {
      localStorage.removeItem("cinepass_pending_booking");
    }
    const bookingId = callbackBookingId || storedBookingId;
    if (bookingId) {
      queueMicrotask(() => {
        setPaymentBookingId(bookingId);
        setPaymentBanner({
          type: "pending",
          message: "Checking the payment. If it wasn’t completed, CinePass will cancel checkout and release the seats automatically.",
        });
      });
    }
    if (callbackBookingId) setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let retryTimer = null;
    let active = true;
    let fetching = false;
    let lastFetchedAt = 0;
    const lastVerificationAt = new Map();
    const BOOKING_TICKET_COLUMNS =
      "booking_id,movie_title,theater_name,show_date,show_time,seat,price,customer_name,payment_id,payment_method,ticket_token,scanned_at";

    const stopPendingRetry = () => {
      if (retryTimer) {
        clearInterval(retryTimer);
        retryTimer = null;
      }
    };

    const fetchUserTickets = async (showLoader = false, force = false) => {
      if (!user) {
        setMyTickets([]);
        setLoading(false);
        return;
      }
      if (fetching) return;
      const now = Date.now();
      if (!force && now - lastFetchedAt < 8000) return;
      fetching = true;
      lastFetchedAt = now;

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
      if (pendingIds.length > 0 && !retryTimer) {
        retryTimer = setInterval(() => {
          if (document.visibilityState === "visible") fetchUserTickets(false, true);
        }, 30000);
      } else if (pendingIds.length === 0) {
        stopPendingRetry();
      }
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
        .select(BOOKING_TICKET_COLUMNS)
        .eq("status", "confirmed")
        .order("created_at", { ascending: false });

      if (active && !error && data) {
        const grouped = Object.values(
          data.reduce((acc, row) => {
            if (!acc[row.booking_id]) {
              acc[row.booking_id] = {
                id: row.booking_id,
                movieTitle: row.movie_title,
                poster: row.movie_title === MOVIE_EDITORIAL.title ? MOVIE_EDITORIAL.poster : null,
                theaterName: row.theater_name,
                date: row.show_date,
                time: row.show_time,
                ticketToken: row.ticket_token || null,
                seats: [],
                totalAmount: 0,
                customerName: row.customer_name || user.email || "Guest",
                customerPhone: "",
                paymentId: row.payment_id,
                paymentMethod: row.payment_method || "razorpay",
              };
            }
            if (!acc[row.booking_id].ticketToken && row.ticket_token) {
              acc[row.booking_id].ticketToken = row.ticket_token;
            }
            acc[row.booking_id].seats.push({ label: row.seat, token: row.ticket_token, scannedAt: row.scanned_at });
            acc[row.booking_id].totalAmount += Number(row.price || 0);
            return acc;
          }, {})
        ).map((ticket) => {
          const sortedSeats = [...ticket.seats].sort((a, b) => compareSeats(a.label, b.label));
          return {
            ...ticket,
            seats: sortedSeats,
            allScanned: sortedSeats.length > 0 && sortedSeats.every((seat) => Boolean(seat.scannedAt)),
          };
        });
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

    fetchUserTickets(true, true);

    const channel = supabase
      .channel(`my-bookings-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings", filter: `user_id=eq.${user.id}` }, () => fetchUserTickets(false, true))
      .subscribe();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") fetchUserTickets();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      active = false;
      stopPendingRetry();
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      supabase.removeChannel(channel);
    };
  }, [user, paymentBookingId]);

  useEffect(() => {
    const handleReleased = (event) => {
      const bookingId = event.detail?.bookingId;
      if (!bookingId || bookingId !== paymentBookingId) return;
      setPaymentBanner({ type: "cancelled", message: "Payment wasn’t completed. Checkout was cancelled and the seats were released." });
      clearPendingPayment(bookingId);
    };
    const handlePaid = (event) => {
      if (event.detail?.bookingId === paymentBookingId) {
        setPaymentBanner({ type: "pending", message: "Razorpay reports payment completed. Your M-Ticket is being confirmed." });
      }
    };
    window.addEventListener("cinepass:checkout-released", handleReleased);
    window.addEventListener("cinepass:checkout-paid", handlePaid);
    return () => {
      window.removeEventListener("cinepass:checkout-released", handleReleased);
      window.removeEventListener("cinepass:checkout-paid", handlePaid);
    };
  }, [paymentBookingId]);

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
          <MyBookingsSkeleton />
        ) : myTickets.length === 0 ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-10 text-center">
            <p className="text-zinc-300 font-semibold">
              No tickets booked under this account yet.
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Choose a film from the currently listed shows to book seats.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {myTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden flex flex-col sm:flex-row shadow-xl"
              >
                {ticket.poster ? <LazyImage src={ticket.poster} alt={ticket.movieTitle} loading="lazy" decoding="async" wrapperClassName="aspect-[2/3] w-36 shrink-0 self-center bg-black sm:self-auto" className="h-full w-full object-cover" /> : <div aria-hidden="true" className="flex min-h-40 w-full items-center justify-center bg-black px-4 text-center text-xl font-black text-zinc-500 sm:w-36">{ticket.movieTitle}</div>}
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
                        Members &amp; Seats ({ticket.seats.length})
                      </span>
                      <p className="font-bold text-rose-400 mt-0.5">
                        {ticket.seats.map((seat) => seat.label).join(", ")}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!ticket.ticketToken}
                    onClick={() => ticket.ticketToken && setExpandedTicket(ticket)}
                    aria-label={ticket.ticketToken ? "Expand M-Ticket QR code" : undefined}
                    className="flex w-full flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-white p-3.5 text-left text-zinc-950 transition hover:ring-2 hover:ring-rose-500/70 disabled:cursor-default cursor-pointer"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                      {ticket.ticketToken ? (
                        <QRCodeSVG value={ticket.ticketToken} size={108} level="M" includeMargin className="shrink-0" />
                      ) : (
                        <QrCode className="m-5 h-8 w-8 shrink-0" />
                      )}
                      <div className="space-y-1">
                        <span className="inline-flex items-center rounded-full bg-zinc-900 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                          Admits {ticket.seats.length} {ticket.seats.length === 1 ? "Member" : "Members"}
                        </span>
                        <p className="text-xs font-extrabold tracking-wide text-zinc-900">
                          Seats: {ticket.seats.map((seat) => seat.label).join(", ")}
                        </p>
                        <p className="text-[11px] font-medium text-zinc-600">
                          {ticket.allScanned
                            ? "Checked in · This QR has already been scanned"
                            : "One QR covers all seats in this purchase — show once at entry"}
                        </p>
                      </div>
                    </div>
                    {ticket.ticketToken && (
                      <span className="inline-flex shrink-0 items-center gap-1.5 self-start sm:self-center rounded-lg border border-zinc-200 bg-zinc-100 px-2.5 py-1.5 text-[11px] font-bold text-zinc-800">
                        <Maximize2 className="h-3.5 w-3.5" />
                        Tap to expand
                      </span>
                    )}
                  </button>

                  <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
                    <span>
                      Attendee:{" "}
                      <strong className="text-zinc-200">
                        {ticket.customerName}
                      </strong>{" "}
                      · {ticket.seats.length} {ticket.seats.length === 1 ? "member" : "members"}
                      {ticket.customerPhone ? ` (${ticket.customerPhone})` : ""}
                    </span>
                    <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                      <QrCode className="w-4 h-4" /> {ticket.paymentMethod === "cash" ? "Paid by cash" : "Paid online"} · ₹{ticket.totalAmount}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {activeExpandedTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded M-Ticket QR code"
          onClick={() => setExpandedTicket(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
                  M-Ticket Entry Pass
                </span>
                <h3 className="truncate text-lg font-extrabold text-white">
                  {activeExpandedTicket.movieTitle}
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {activeExpandedTicket.date} · {activeExpandedTicket.time}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpandedTicket(null)}
                aria-label="Close expanded QR"
                className="rounded-lg border border-zinc-700 bg-zinc-950 p-2 text-zinc-300 transition hover:bg-zinc-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-col items-center rounded-2xl bg-white p-5 text-center text-zinc-950">
              <QRCodeSVG
                value={activeExpandedTicket.ticketToken}
                size={260}
                level="M"
                includeMargin
                className="h-60 w-60 max-w-full sm:h-64 sm:w-64"
              />
              <span className="mt-3 inline-flex items-center rounded-full bg-zinc-900 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-white">
                Admits {activeExpandedTicket.seats.length}{" "}
                {activeExpandedTicket.seats.length === 1 ? "Member" : "Members"}
              </span>
              <p className="mt-2 text-sm font-extrabold tracking-wide text-zinc-900">
                Seats: {activeExpandedTicket.seats.map((seat) => seat.label).join(", ")}
              </p>
              <p className="mt-1 text-[11px] font-medium text-zinc-600">
                {activeExpandedTicket.allScanned
                  ? "Checked in · This QR has already been scanned"
                  : "Present this QR code to staff at the entrance"}
              </p>
            </div>

            <div className="mt-4 space-y-1 text-xs text-zinc-400">
              <p>
                Attendee: <strong className="text-zinc-200">{activeExpandedTicket.customerName}</strong>
              </p>
              <p className="truncate">{activeExpandedTicket.theaterName}</p>
              <p className="break-all font-mono text-[10px] text-zinc-500">
                Booking ID: {activeExpandedTicket.id}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
