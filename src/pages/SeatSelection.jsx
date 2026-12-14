import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { supabase } from "../supabaseClient";
import PaymentModal from "../components/PaymentModal";

// TEMPORARY TESTING OVERRIDE:
// Set to 1 for ₹1 Razorpay test bookings; set to null to use theater.price (₹150)
const TEST_TICKET_PRICE = 1;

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

export default function SeatSelection({ bookings, setBookings, user }) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [bookedSeats, setBookedSeats] = useState([]);
  const [customerName, setCustomerName] = useState(
    user?.user_metadata?.full_name || ""
  );
  const [customerPhone, setCustomerPhone] = useState("");
  const [showPayment, setShowPayment] = useState(false);

  const movie = state?.movie;
  const theater = state?.theater;
  const time = state?.time;
  const date = state?.date;

  const effectivePrice =
    TEST_TICKET_PRICE !== null ? TEST_TICKET_PRICE : theater?.price || 150;

  useEffect(() => {
    if (user?.user_metadata?.full_name && !customerName) {
      setCustomerName(user.user_metadata.full_name);
    }
  }, [user]);

  useEffect(() => {
    if (!movie || !theater || !date || !time) return;

    const fetchBookedSeats = async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select("seat")
        .eq("movie_title", movie.title)
        .eq("theater_name", theater.name)
        .eq("show_date", date)
        .eq("show_time", time);

      if (!error && data) {
        const occupied = data.map((row) => row.seat);
        setBookedSeats(occupied);
        setSelectedSeats((prev) => prev.filter((s) => !occupied.includes(s)));
      }
    };

    fetchBookedSeats();

    const channel = supabase
      .channel(`seats-${theater.name}-${date}-${time}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const row = payload.new;
            if (
              row &&
              row.movie_title === movie.title &&
              row.theater_name === theater.name &&
              row.show_date === date &&
              row.show_time === time
            ) {
              setBookedSeats((prev) =>
                prev.includes(row.seat) ? prev : [...prev, row.seat]
              );
              setSelectedSeats((prev) => prev.filter((s) => s !== row.seat));
            }
          } else if (payload.eventType === "DELETE") {
            // Re-fetch so deletions work even if REPLICA IDENTITY FULL isn't enabled
            fetchBookedSeats();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [movie, theater, date, time]);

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
    setSelectedSeats((prev) =>
      prev.includes(seatId) ? prev.filter((s) => s !== seatId) : [...prev, seatId]
    );
  };

  const baseAmount = selectedSeats.length * effectivePrice;
  const availableCount = Math.max(0, 86 - bookedSeats.length);

  const handleOpenPayment = (e) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) {
      alert("Please enter your name and phone number for your M-Ticket.");
      return;
    }
    setShowPayment(true);
  };

  const handlePaymentSuccess = async (paymentId, grandTotal) => {
    setShowPayment(false);
    const bookingId = `CP-${Math.floor(100000 + Math.random() * 900000)}`;
    const sortedSeats = [...selectedSeats].sort();

    const rowsToInsert = sortedSeats.map((seat) => ({
      booking_id: bookingId,
      movie_title: movie.title,
      theater_name: theater.name,
      show_date: date,
      show_time: time,
      seat,
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim(),
      price: effectivePrice,
      user_id: user?.id || null,
      payment_id: paymentId,
    }));

    const { error } = await supabase.from("bookings").insert(rowsToInsert);

    if (error) {
      if (error.code === "23505") {
        alert(
          "One of your selected seats was just booked by someone else! Please pick another seat."
        );
      } else {
        alert(`Booking error: ${error.message}`);
      }
      return;
    }

    const newTicket = {
      id: bookingId,
      movieTitle: movie.title,
      poster: movie.poster,
      theaterName: theater.name,
      date,
      time,
      seats: sortedSeats,
      totalAmount: grandTotal,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      paymentId,
    };

    const updated = [newTicket, ...bookings];
    setBookings(updated);
    localStorage.setItem("cinepass_my_tickets", JSON.stringify(updated));
    navigate("/bookings");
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
        className={`w-7 h-7 text-[11px] font-semibold rounded transition ${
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
                {theater.name} | {date} • {time}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 px-3 py-1 rounded-full">
              {availableCount} / 86 Left
            </span>
            <span className="text-xs font-semibold bg-[#DC1C24]/15 border border-[#DC1C24]/30 text-[#EF232C] px-3 py-1 rounded-full">
              ₹{effectivePrice} / ticket
              {TEST_TICKET_PRICE !== null ? " (Test)" : ""}
            </span>
          </div>
        </div>
      </div>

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
            Sold
          </div>
        </div>

        <div className="space-y-2.5 overflow-x-auto max-w-full pb-4">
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
                className="bg-black border border-white/15 focus:border-[#DC1C24] rounded-lg px-3.5 py-2 text-sm text-white outline-none"
              />
              <input
                type="tel"
                required
                placeholder="Phone Number"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="bg-black border border-white/15 focus:border-[#DC1C24] rounded-lg px-3.5 py-2 text-sm text-white outline-none"
              />
            </div>

            <div className="flex items-center justify-between w-full md:w-auto gap-6">
              <div>
                <p className="text-xs text-zinc-400">
                  Seats:{" "}
                  <span className="font-bold text-white">
                    {selectedSeats.join(", ")}
                  </span>
                </p>
                <p className="text-lg font-extrabold text-[#EF232C]">
                  Total: ₹{baseAmount}
                </p>
              </div>
              <button
                type="submit"
                className="bg-[#DC1C24] hover:bg-[#EF232C] text-white font-bold px-7 py-2.5 rounded-lg shadow-lg shadow-[#DC1C24]/25 transition cursor-pointer"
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
        onClose={() => setShowPayment(false)}
        bookingSummary={{
          movieTitle: movie.title,
          theaterName: theater.name,
          date,
          time,
          seats: [...selectedSeats].sort(),
          baseAmount,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
        }}
        onPaymentSuccess={handlePaymentSuccess}
      />
    </div>
  );
}