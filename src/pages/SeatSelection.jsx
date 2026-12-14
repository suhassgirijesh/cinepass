import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { supabase } from "../supabaseClient";
import PaymentModal from "../components/PaymentModal";
import { SHOW_DATES } from "../data/mockdata";

// Exact 86-seater layout for SRV Theatre, Malleshwaram (8 rows: A-H)
// Front 3 rows (A-C): 12 seats each = 36 seats
// Rear 5 rows (D-H): 5 left + 5 right around central booth = 50 seats
// Total = 86 seats
const SRV_SEAT_LAYOUT = [
  { row: "H", left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9, 10] },
  { row: "G", left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9, 10] },
  { row: "F", left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9, 10] },
  { row: "E", left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9, 10] },
  { row: "D", left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9, 10] },
  { row: "C", full: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  { row: "B", full: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  { row: "A", full: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
];

export default function SeatSelection({ user }) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [bookedSeats, setBookedSeats] = useState([]);
  const [pricePaise, setPricePaise] = useState(Math.round(Number(state?.price || 150) * 100));
  const [customerName, setCustomerName] = useState(user?.user_metadata?.full_name || "");
  const [showPayment, setShowPayment] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState(null);
  const [cancellingPrevious, setCancellingPrevious] = useState(false);
  const [seatRefreshVersion, setSeatRefreshVersion] = useState(0);

  const movie = state?.movie;
  const theater = state?.theater;
  const time = state?.time;
  const date = state?.date;
  const dateLabel = SHOW_DATES.find((showDate) => showDate.id === date)?.fullDate || date;

  const effectivePrice = pricePaise / 100;

  useEffect(() => {
    if (!movie || !theater || !date || !time) return;

    const fetchBookedSeats = async () => {
      const [{ data, error }, { data: pricing }] = await Promise.all([
        supabase.rpc("get_show_booked_seats", {
          p_movie_title: movie.title,
          p_theater_name: theater.name,
          p_show_date: date,
          p_show_time: time,
        }),
        supabase.from("ticket_pricing").select("price_paise").eq("singleton", true).maybeSingle(),
      ]);

      if (pricing && Number.isSafeInteger(Number(pricing.price_paise))) {
        setPricePaise(Number(pricing.price_paise));
      }

      if (!error && data) {
        const occupied = data
          .filter((row) => !row.reservation_expires_at || new Date(row.reservation_expires_at).getTime() > Date.now())
          .map((row) => row.seat);
        setBookedSeats(occupied);
        setSelectedSeats((prev) => prev.filter((s) => !occupied.includes(s)));
      }
    };

    fetchBookedSeats();
    const refreshTimer = setInterval(fetchBookedSeats, 5000);

    return () => {
      clearInterval(refreshTimer);
    };
  }, [movie, theater, date, time, seatRefreshVersion]);

  useEffect(() => {
    const syncPendingCheckout = () => {
      try {
        const pending = JSON.parse(localStorage.getItem("cinepass_pending_booking") || "null");
        setPendingCheckout(typeof pending?.bookingId === "string" ? pending : null);
      } catch {
        setPendingCheckout(null);
      }
    };
    syncPendingCheckout();
    window.addEventListener("pageshow", syncPendingCheckout);
    window.addEventListener("focus", syncPendingCheckout);
    return () => {
      window.removeEventListener("pageshow", syncPendingCheckout);
      window.removeEventListener("focus", syncPendingCheckout);
    };
  }, []);

  if (!state) {
    return (
      <div className="min-h-screen bg-black text-white p-10 text-center">
        <p className="text-zinc-400 mb-4">Please select a showtime first.</p>
        <button
          onClick={() => navigate("/")}
          className="bg-[#DC1C24] hover:bg-[#EF232C] text-white px-5 py-2 rounded-lg font-semibold cursor-pointer"
        >
          Go Home
        </button>
      </div>
    );
  }

  const toggleSeat = (seatId) => {
    if (bookedSeats.includes(seatId)) return;
    if (!selectedSeats.includes(seatId) && selectedSeats.length >= 10) {
      alert("You can book up to 10 seats per checkout.");
      return;
    }
    setSelectedSeats((prev) =>
      prev.includes(seatId) ? prev.filter((s) => s !== seatId) : [...prev, seatId]
    );
  };

  const baseAmount = Number((selectedSeats.length * effectivePrice).toFixed(2));
  const availableCount = Math.max(0, 86 - bookedSeats.length);

  const handleOpenPayment = (e) => {
    e.preventDefault();
    if (!user) {
      alert("Please sign in with Google before booking seats.");
      return;
    }
    if (!customerName.trim() || selectedSeats.length === 0) {
      alert("Please enter your name and select at least one seat.");
      return;
    }
    setShowPayment(true);
  };

  const handleCancelHold = async () => {
    // Booking holds expire automatically after 25 minutes if payment is not completed.
    setShowPayment(false);
  };

  const handlePaymentStarted = () => setShowPayment(false);

  const cancelPreviousCheckout = async () => {
    if (!pendingCheckout?.bookingId || cancellingPrevious) return;
    setCancellingPrevious(true);
    const { data, error } = await supabase.functions.invoke("cancel-payment", {
      body: { bookingId: pendingCheckout.bookingId },
    });
    setCancellingPrevious(false);
    if (error) {
      alert(error.message || "Could not cancel checkout. Seats remain held for safety.");
      return;
    }
    if (data?.status === "paid") {
      navigate("/bookings");
      return;
    }
    try {
      const current = JSON.parse(localStorage.getItem("cinepass_pending_booking") || "null");
      if (current?.bookingId === pendingCheckout.bookingId) localStorage.removeItem("cinepass_pending_booking");
    } catch {
      localStorage.removeItem("cinepass_pending_booking");
    }
    setPendingCheckout(null);
    setSeatRefreshVersion((version) => version + 1);
  };

  const renderSeatButton = (rowLetter, col) => {
    const seatId = `${rowLetter}${col}`;
    const isBooked = bookedSeats.includes(seatId);
    const isSelected = selectedSeats.includes(seatId);

    return (
      <button
        key={seatId}
        type="button"
        disabled={isBooked}
        onClick={() => toggleSeat(seatId)}
        title={`Seat ${seatId}`}
        aria-label={`Seat ${seatId}${isBooked ? ", unavailable" : isSelected ? ", selected" : ", available"}`}
        aria-pressed={isSelected}
        className={`h-8 w-8 text-[11px] font-semibold rounded transition touch-manipulation ${
          isBooked
            ? "bg-zinc-800 text-zinc-600 cursor-not-allowed"
            : isSelected
            ? "bg-[#DC1C24] text-white shadow-md shadow-[#DC1C24]/30 cursor-pointer"
            : "border border-[#DC1C24]/70 text-[#EF232C] hover:bg-[#DC1C24]/20 cursor-pointer"
        }`}
      >
        {col}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col justify-between">
      {/* Top Show Info Bar */}
      <div className="bg-zinc-950 border-b border-white/10 px-4 py-3">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="p-2 hover:bg-zinc-900 rounded-full cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5 text-zinc-300" />
            </button>
            <div>
              <h1 className="font-bold text-white">{movie.title}</h1>
              <p className="text-xs text-zinc-400">
                {theater.name} | {dateLabel} • {time}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 px-3 py-1 rounded-full">
              {availableCount} / 86 Left
            </span>
            <span className="text-xs font-semibold bg-[#DC1C24]/15 border border-[#DC1C24]/30 text-[#EF232C] px-3 py-1 rounded-full">₹{effectivePrice} / ticket</span>
          </div>
        </div>
      </div>

      {pendingCheckout && (
        <div className="mx-auto mt-4 flex w-full max-w-5xl flex-col gap-3 border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-amber-100">Your previous checkout may still be holding seats. Cancel it safely to release them, or manage the payment in My Tickets.</p>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" onClick={() => navigate("/bookings")} className="min-h-10 border border-amber-500/40 px-3 text-xs font-semibold text-amber-100">My Tickets</button>
            <button type="button" onClick={cancelPreviousCheckout} disabled={cancellingPrevious} className="min-h-10 bg-zinc-800 px-3 text-xs font-semibold text-white disabled:opacity-60">{cancellingPrevious ? "Cancelling…" : "Cancel & release seats"}</button>
          </div>
        </div>
      )}

      {/* 86-Seat Auditorium Grid */}
      <div className="max-w-3xl mx-auto w-full px-4 py-10 flex flex-col items-center">
        <div className="flex gap-6 text-xs text-zinc-400 mb-8">
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded border border-[#DC1C24] inline-block" />
            Available
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded bg-[#DC1C24] inline-block" />
            Selected
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded bg-zinc-800 inline-block" />
            Unavailable
          </div>
        </div>

        <div className="w-full max-w-full space-y-2.5 overflow-x-auto pb-4">
          {SRV_SEAT_LAYOUT.map((rowConfig) => (
            <div key={rowConfig.row} className="flex items-center gap-2.5">
              <span className="w-5 text-xs font-bold text-zinc-500 text-right">
                {rowConfig.row}
              </span>

              {rowConfig.full ? (
                <div className="flex gap-1.5">
                  {rowConfig.full.map((col) =>
                    renderSeatButton(rowConfig.row, col)
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  {rowConfig.left.map((col) =>
                    renderSeatButton(rowConfig.row, col)
                  )}

                  {/* Central Projection / Entrance Booth */}
                  <div className="w-14 h-7 mx-0.5 rounded bg-zinc-950 border border-white/10 flex items-center justify-center text-[9px] uppercase tracking-wider text-zinc-500 select-none">
                    {rowConfig.row === "F" ? "Booth" : ""}
                  </div>

                  {rowConfig.right.map((col) =>
                    renderSeatButton(rowConfig.row, col)
                  )}
                </div>
              )}

              <span className="w-5 text-xs font-bold text-zinc-500 text-left">
                {rowConfig.row}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-10 w-72 sm:w-96 text-center">
          <div className="h-2 bg-gradient-to-r from-transparent via-[#DC1C24] to-transparent rounded-full shadow-lg shadow-[#DC1C24]/40" />
          <p className="text-[11px] text-zinc-500 mt-2 uppercase tracking-widest">
            Screen This Way
          </p>
        </div>
      </div>

      {/* Bottom Checkout Bar */}
      {selectedSeats.length > 0 && (
        <form
          onSubmit={handleOpenPayment}
          className="bg-zinc-950 border-t border-white/10 p-4 sticky bottom-0"
        >
          <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
              <input
                type="text"
                required
                placeholder="Your Full Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full sm:w-auto bg-black border border-white/15 focus:border-[#DC1C24] rounded-lg px-3.5 py-3 text-base sm:text-sm text-white outline-none"
              />
            </div>

            <div className="flex items-center justify-between w-full md:w-auto gap-6">
              <div>
                <p className="text-xs text-zinc-400">
                  Seats:{" "}
                  <span className="font-bold text-white">
                    <span className="break-all">{selectedSeats.join(", ")}</span>
                  </span>
                </p>
                <p className="text-lg font-extrabold text-[#EF232C]">
                  Total: ₹{baseAmount}
                </p>
              </div>
              <button
                type="submit"
                className="min-h-11 bg-[#DC1C24] hover:bg-[#EF232C] text-white font-bold px-7 py-3 rounded-lg shadow-lg shadow-[#DC1C24]/25 transition cursor-pointer touch-manipulation"
              >
                Proceed to Pay
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Payment Gateway Modal */}
      <PaymentModal
        isOpen={showPayment}
        onClose={handleCancelHold}
        bookingSummary={{
          movieTitle: movie.title,
          theaterName: theater.name,
          date,
          dateLabel,
          time,
          seats: [...selectedSeats].sort(),
          baseAmount,
          customerName: customerName.trim(),
          userId: user?.id,
        }}
        onPaymentStarted={handlePaymentStarted}
        user={user}
      />
    </div>
  );
}
