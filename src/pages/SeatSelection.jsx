import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { supabase } from "../supabaseClient";
import PaymentModal from "../components/PaymentModal";
import { SeatMapSkeleton } from "../components/Skeletons";
import { formatShowDateLong, formatScheduleTime, showBookingStatus } from "../utils/showSchedule";
import { SRV_SEAT_LAYOUT } from "../utils/seatBlocks";

export default function SeatSelection({ user }) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [bookedSeats, setBookedSeats] = useState([]);
  const [seatAvailabilityStatus, setSeatAvailabilityStatus] = useState("loading");
  const [pricePaise, setPricePaise] = useState(0);
  const [customerName, setCustomerName] = useState(user?.user_metadata?.full_name || "");
  const [showPayment, setShowPayment] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState(null);
  const [seatRefreshVersion, setSeatRefreshVersion] = useState(0);
  const [currentShow, setCurrentShow] = useState(null);
  const [scheduleMissing, setScheduleMissing] = useState(false);
  const [scheduleNow, setScheduleNow] = useState(0);

  const movie = state?.movie;
  const theater = state?.theater;
  const time = state?.time;
  const date = state?.date;
  const dateLabel = formatShowDateLong(date) || date;
  const activeShow = currentShow || (state?.showId ? {
    id: state.showId,
    is_active: !scheduleMissing,
    booking_opens_at: state.bookingOpensAt,
    booking_closes_at: state.bookingClosesAt,
  } : null);
  const bookingStatus = showBookingStatus(activeShow, scheduleNow || undefined);
  const canBook = Boolean(state?.showId) && bookingStatus === "open";
  const canSelectSeats = canBook && pricePaise > 0;

  const effectivePrice = pricePaise / 100;

  useEffect(() => {
    if (!state?.showId) return undefined;
    let active = true;
    const fetchShow = async () => {
      const { data, error } = await supabase
        .from("shows")
        .select("id,is_active,booking_opens_at,booking_closes_at")
        .eq("id", state.showId)
        .maybeSingle();
      if (!active) return;
      if (error || !data) setScheduleMissing(true);
      else {
        setScheduleMissing(false);
        setCurrentShow(data);
      }
    };
    fetchShow();
    const showChannel = supabase
      .channel(`seat-show-schedule-${state.showId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shows", filter: `id=eq.${state.showId}` },
        (payload) => {
          if (!active) return;
          if (payload.eventType === "DELETE") {
            setScheduleMissing(true);
          } else if (payload.new) {
            setScheduleMissing(false);
            setCurrentShow(payload.new);
          }
        }
      )
      .subscribe();
    const clock = window.setInterval(() => setScheduleNow(Date.now()), 15000);
    const clockStart = window.setTimeout(() => setScheduleNow(Date.now()), 0);
    return () => {
      active = false;
      supabase.removeChannel(showChannel);
      window.clearInterval(clock);
      window.clearTimeout(clockStart);
    };
  }, [state?.showId]);

  useEffect(() => {
    let active = true;
    const fetchTicketPrice = async () => {
      const { data: pricing, error: pricingError } = await supabase
        .from("ticket_pricing")
        .select("price_paise")
        .eq("singleton", true)
        .maybeSingle();
      if (active && !pricingError && pricing && Number.isSafeInteger(Number(pricing.price_paise))) {
        setPricePaise(Number(pricing.price_paise));
      }
    };
    fetchTicketPrice();
    const priceChannel = supabase
      .channel("seat-selection-ticket-price")
      .on("postgres_changes", { event: "*", schema: "public", table: "ticket_pricing" }, (payload) => {
        if (!active) return;
        if (payload.new && Number.isSafeInteger(Number(payload.new.price_paise))) {
          setPricePaise(Number(payload.new.price_paise));
        }
      })
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(priceChannel);
    };
  }, []);

  useEffect(() => {
    if (!movie || !theater || !date || !time) return;
    let active = true;
    let inFlight = false;
    let lastFetchedAt = 0;

    const fetchBookedSeats = async (force = false) => {
      if (!active || inFlight) return;
      if (!force && document.visibilityState === "hidden") return;
      const now = Date.now();
      if (!force && now - lastFetchedAt < 4000) return;
      inFlight = true;
      lastFetchedAt = now;
      try {
        const { data, error } = await supabase.rpc("get_show_booked_seats", {
          p_movie_title: movie.title,
          p_theater_name: theater.name,
          p_show_date: date,
          p_show_time: time,
        });

        if (!active) return;
        if (error || !data) {
          console.error("Could not load seat availability", error);
          setSeatAvailabilityStatus("error");
          setSelectedSeats([]);
          return;
        }

        const nowTime = Date.now();
        const occupied = data
          .filter((row) => !row.reservation_expires_at || new Date(row.reservation_expires_at).getTime() > nowTime)
          .map((row) => row.seat);
        setBookedSeats(occupied);
        setSelectedSeats((prev) => prev.filter((s) => !occupied.includes(s)));
        setSeatAvailabilityStatus("ready");
      } catch (error) {
        if (!active) return;
        console.error("Seat availability request failed", error);
        setSeatAvailabilityStatus("error");
        setSelectedSeats([]);
      } finally {
        inFlight = false;
      }
    };

    fetchBookedSeats(true);
    const refreshTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") fetchBookedSeats();
    }, 15000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") fetchBookedSeats();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      active = false;
      window.clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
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
    window.addEventListener("cinepass:checkout-released", syncPendingCheckout);
    return () => {
      window.removeEventListener("pageshow", syncPendingCheckout);
      window.removeEventListener("focus", syncPendingCheckout);
      window.removeEventListener("cinepass:checkout-released", syncPendingCheckout);
    };
  }, []);

  useEffect(() => {
    const handleReleased = () => setSeatRefreshVersion((version) => version + 1);
    const handlePaid = () => navigate("/bookings");
    window.addEventListener("cinepass:checkout-released", handleReleased);
    window.addEventListener("cinepass:checkout-paid", handlePaid);
    return () => {
      window.removeEventListener("cinepass:checkout-released", handleReleased);
      window.removeEventListener("cinepass:checkout-paid", handlePaid);
    };
  }, [navigate]);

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
    if (!canSelectSeats) return;
    if (seatAvailabilityStatus !== "ready") return;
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
    if (!canBook) {
      alert(bookingStatus === "upcoming" ? "Bookings for this show have not opened yet." : "Bookings for this show are closed.");
      return;
    }
    if (seatAvailabilityStatus !== "ready") {
      alert("Seat availability could not be confirmed. Please wait a moment and try again.");
      return;
    }
    if (pricePaise <= 0) {
      alert("The current ticket price is still loading. Please wait a moment and try again.");
      return;
    }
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

  const renderSeatButton = (rowLetter, col) => {
    const seatId = `${rowLetter}${col}`;
    const isBooked = bookedSeats.includes(seatId);
    const isSelected = selectedSeats.includes(seatId);
    const isUnavailable = isBooked || !canSelectSeats || seatAvailabilityStatus !== "ready";

    return (
      <button
        key={seatId}
        type="button"
        disabled={isUnavailable}
        onClick={() => toggleSeat(seatId)}
        title={`Seat ${seatId}`}
        aria-label={`Seat ${seatId}${isBooked ? ", unavailable" : !canBook ? ", booking closed" : pricePaise <= 0 ? ", loading ticket price" : seatAvailabilityStatus === "loading" ? ", checking availability" : seatAvailabilityStatus === "error" ? ", availability could not be confirmed" : isSelected ? ", selected" : ", available"}`}
        aria-pressed={isSelected}
        className={`h-8 w-8 text-[11px] font-semibold rounded transition touch-manipulation ${
          isBooked
            ? "bg-zinc-800 text-zinc-600 cursor-not-allowed"
            : !canSelectSeats || seatAvailabilityStatus !== "ready"
            ? "bg-zinc-900 text-zinc-600 cursor-not-allowed"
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
              {seatAvailabilityStatus === "ready" ? availableCount : "—"} / 86 Left
            </span>
            <span className="text-xs font-semibold bg-[#DC1C24]/15 border border-[#DC1C24]/30 text-[#EF232C] px-3 py-1 rounded-full">{pricePaise > 0 ? `₹${effectivePrice} / ticket` : "Loading price…"}</span>
          </div>
        </div>
      </div>

      {pendingCheckout && (
        <p role="status" className="mx-auto mt-4 w-full max-w-5xl border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">
          Checking your previous checkout. If payment wasn’t completed, CinePass will cancel it and release those seats automatically.
        </p>
      )}

      {!canBook && <p role="status" className="mx-auto mt-4 w-full max-w-5xl border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">{bookingStatus === "upcoming" ? `Bookings open ${formatScheduleTime(activeShow?.booking_opens_at, true)}.` : bookingStatus === "inactive" ? "This show is no longer available for booking." : "Bookings for this show are closed."}</p>}
      {canBook && pricePaise <= 0 && <p role="status" className="mx-auto mt-4 w-full max-w-5xl border border-white/10 bg-zinc-950 px-4 py-3 text-sm text-zinc-300">Loading the current ticket price…</p>}
      {seatAvailabilityStatus === "loading" && <p role="status" className="mx-auto mt-4 w-full max-w-5xl border border-white/10 bg-zinc-950 px-4 py-3 text-sm text-zinc-300">Checking seat availability…</p>}
      {seatAvailabilityStatus === "error" && <p role="alert" className="mx-auto mt-4 w-full max-w-5xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">We couldn’t verify which seats are available. Booking is paused while we reconnect. This page will retry automatically.</p>}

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

        {seatAvailabilityStatus === "loading" ? (
          <SeatMapSkeleton />
        ) : (
        <div className="w-full max-w-full overflow-x-auto pb-4">
          <div className="min-w-max space-y-2.5">
          {SRV_SEAT_LAYOUT.map((rowConfig) => (
            <div key={rowConfig.row} className="mx-auto flex w-max items-center gap-2.5">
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
        </div>
        )}

        <div className="mt-10 w-[min(90vw,32rem)] text-center">
          <div className="h-2 bg-gradient-to-r from-transparent via-[#DC1C24] to-transparent rounded-full shadow-lg shadow-[#DC1C24]/40" />
          <p className="text-[11px] text-zinc-500 mt-2 uppercase tracking-widest">
            Screen This Way
          </p>
        </div>
      </div>

      {/* Bottom Checkout Bar */}
      {selectedSeats.length > 0 && canBook && (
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
          showId: state.showId,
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
