import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Ticket,
  Calendar,
  Clock,
  MapPin,
  QrCode,
  Lock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { MOVIES } from "../data/mockdata";

export default function MyBookings({ user }) {
  const [myTickets, setMyTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchParams, setSearchParams] = useSearchParams();
  const [paymentBanner, setPaymentBanner] = useState(null);

  useEffect(() => {
    const paymentStatus =
      searchParams.get("payment") || searchParams.get("payu_status");
    const newBookingId = searchParams.get("booking_id");

    if (paymentStatus === "success") {
      const pendingRaw = localStorage.getItem("cinepass_pending_razorpay");
      let fallbackRef = newBookingId;
      if (pendingRaw) {
        try {
          const parsed = JSON.parse(pendingRaw);
          if (!fallbackRef && parsed?.bookingRef) {
            fallbackRef = parsed.bookingRef;
          }
        } catch (_) {}
      }
      localStorage.removeItem("cinepass_pending_razorpay");
      localStorage.removeItem("cinepass_pending_payu");

      setPaymentBanner({
        type: "success",
        message: `Payment confirmed! Your M-Ticket (${fallbackRef || "Confirmed"}) is ready below.`,
      });
      setSearchParams({}, { replace: true });
    } else if (paymentStatus === "failed") {
      setPaymentBanner({
        type: "failed",
        message: "Payment was not completed or failed. No seats were charged.",
      });
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let retryTimer;

    const fetchUserTickets = async () => {
      if (!user) {
        setMyTickets([]);
        setLoading(false);
        return;
      }

      setLoading(true);
      const { data, error } = await supabase
        .from("bookings")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (!error && data) {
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
                customerPhone: row.customer_phone || "",
                paymentId: row.payment_id,
              };
            }
            acc[row.booking_id].seats.push(row.seat);
            acc[row.booking_id].totalAmount += Number(row.price || 0);
            return acc;
          }, {})
        );
        setMyTickets(grouped);
      }
      setLoading(false);
    };

    fetchUserTickets();

    // Re-fetch once after 2.5s when returning from Razorpay so webhook rows appear immediately
    if (paymentBanner?.type === "success") {
      retryTimer = setTimeout(fetchUserTickets, 2500);
    }

    return () => {
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [user, paymentBanner]);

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
    <div className="min-h-screen bg-zinc-950 text-white py-10 px-4">
      <div className="max-w-4xl mx-auto">
        {paymentBanner && (
          <div
            className={`mb-6 rounded-xl border px-4 py-3 text-sm flex items-center gap-2.5 ${
              paymentBanner.type === "success"
                ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-300"
                : "bg-rose-950/60 border-rose-500/40 text-rose-300"
            }`}
          >
            {paymentBanner.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 text-rose-400" />
            )}
            <span>{paymentBanner.message}</span>
          </div>
        )}

        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-extrabold flex items-center gap-2.5">
              <Ticket className="w-6 h-6 text-rose-500" />
              My M-Tickets
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              Showing bookings only for{" "}
              <span className="text-zinc-200">{user.email || user.phone}</span>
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
                      <span className="text-sm font-mono font-bold text-zinc-200">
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
                        {ticket.seats.sort().join(", ")}
                      </p>
                    </div>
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