import { useState } from "react";
import { X, ShieldCheck, Ticket, Loader2 } from "lucide-react";
import { supabase } from "../supabaseClient";

export default function PaymentModal({
  isOpen,
  onClose,
  bookingSummary,
  user,
}) {
  const [loading, setLoading] = useState(false);

  if (!isOpen || !bookingSummary) return null;

  const {
    movieTitle,
    theaterName,
    date,
    time,
    seats,
    baseAmount,
    customerName,
    customerPhone,
  } = bookingSummary;

  const convenienceFee = 0;
  const grandTotal = Number(baseAmount + convenienceFee).toFixed(2);

  const handlePayUPay = async () => {
    setLoading(true);

    // 1. Re-verify seats are still free in Supabase before redirecting to PayU
    const { data: conflictRows, error: checkError } = await supabase
      .from("bookings")
      .select("seat")
      .eq("movie_title", movieTitle)
      .eq("theater_name", theaterName)
      .eq("show_date", date)
      .eq("show_time", time)
      .in("seat", seats);

    if (checkError) {
      setLoading(false);
      alert(`Seat check failed: ${checkError.message}`);
      return;
    }

    if (conflictRows && conflictRows.length > 0) {
      setLoading(false);
      alert(
        `Seat(s) ${conflictRows
          .map((r) => r.seat)
          .join(", ")} were just taken! Please pick different seats.`
      );
      onClose();
      return;
    }

    // 2. Save pending booking details locally as a backup before PayU redirect
    const txnid = `CP${Date.now()}`;
    const pendingBooking = {
      txnid,
      movieTitle,
      theaterName,
      date,
      time,
      seats,
      grandTotal: Number(grandTotal),
      customerName,
      customerPhone,
    };
    localStorage.setItem(
      "cinepass_pending_payu",
      JSON.stringify(pendingBooking)
    );

    const productinfo = `${movieTitle} - ${seats.join(",")}`;
    const email = user?.email || "tickets@cinepass.in";
    const udf1 = seats.join(",");
    const udf2 = `${date}|${time}`;
    const udf3 = `${movieTitle}|${theaterName}`;
    const udf4 = user?.id || "";

    // 3. Request SHA-512 hash from Supabase Edge Function (payu-hash)
    const { data: hashData, error: fnError } = await supabase.functions.invoke(
      "payu-hash",
      {
        body: {
          txnid,
          amount: grandTotal,
          productinfo,
          firstname: customerName,
          email,
          udf1,
          udf2,
          udf3,
          udf4,
        },
      }
    );

    if (fnError || !hashData?.hash) {
      setLoading(false);
      alert(
        `Could not start PayU payment: ${fnError?.message || "Hash error"}`
      );
      return;
    }

    // 4. Build callback URL pointing to Supabase Edge Function (payu-callback)
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const returnPage = `${window.location.origin}/bookings`;
    const callbackUrl = `${supabaseUrl}/functions/v1/payu-callback?return_to=${encodeURIComponent(
      returnPage
    )}`;

    const fields = {
      key: hashData.key,
      txnid,
      amount: grandTotal,
      productinfo,
      firstname: customerName,
      email,
      phone: customerPhone,
      udf1,
      udf2,
      udf3,
      udf4,
      surl: callbackUrl,
      furl: callbackUrl,
      hash: hashData.hash,
    };

    // 5. Submit POST form to PayU Live Checkout
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "https://secure.payu.in/_payment";

    Object.entries(fields).forEach(([k, v]) => {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = k;
      input.value = String(v);
      form.appendChild(input);
    });

    document.body.appendChild(form);
    form.submit();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-zinc-950 border border-white/15 rounded-2xl max-w-md w-full p-6 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2">
            <Ticket className="w-5 h-5 text-[#DC1C24]" />
            <h2 className="font-bold text-lg">Confirm Booking</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-5 space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-400">Movie</span>
            <span className="font-semibold">{movieTitle}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Venue</span>
            <span className="font-semibold text-right">{theaterName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Showtime</span>
            <span className="font-semibold">
              {date} • {time}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Seats ({seats.length})</span>
            <span className="font-bold text-[#EF232C]">{seats.join(", ")}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Attendee</span>
            <span className="font-medium">
              {customerName} ({customerPhone})
            </span>
          </div>

          <div className="border-t border-white/10 pt-3 mt-3 space-y-1.5">
            <div className="flex justify-between text-zinc-400">
              <span>Tickets ({seats.length})</span>
              <span>₹{baseAmount}</span>
            </div>
            {convenienceFee > 0 && (
              <div className="flex justify-between text-zinc-400">
                <span>Convenience Fee</span>
                <span>₹{convenienceFee}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-extrabold pt-1">
              <span>Total Payable</span>
              <span className="text-[#EF232C]">₹{grandTotal}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handlePayUPay}
          className="w-full bg-[#DC1C24] hover:bg-[#EF232C] disabled:opacity-60 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-[#DC1C24]/25 transition cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Redirecting to PayU...
            </>
          ) : (
            <>
              <ShieldCheck className="w-4 h-4" />
              Pay ₹{grandTotal} via PayU
            </>
          )}
        </button>

        <p className="text-[11px] text-zinc-500 text-center mt-3">
          Secured by PayU • UPI, Cards & NetBanking
        </p>
      </div>
    </div>
  );
}