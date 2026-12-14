import { useState, useEffect, useCallback, useRef } from "react";
import {
  ShieldCheck,
  Ticket,
  IndianRupee,
  Users,
  LogOut,
  Search,
  Download,
  Trash2,
  Lock,
  Unlock,
  Save,
  QrCode,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { MOVIES, SHOW_DATES, THEATERS } from "../data/mockdata";
import TicketScanner from "../components/TicketScanner";

export default function AdminDashboard({ user }) {
  const [allBookings, setAllBookings] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loadingData, setLoadingData] = useState(true);
  const [ticketPrice, setTicketPrice] = useState("150");
  const [savingPrice, setSavingPrice] = useState(false);
  const [seatBlocks, setSeatBlocks] = useState([]);
  const [blockMovie, setBlockMovie] = useState(MOVIES[0]?.title || "");
  const [blockTheater, setBlockTheater] = useState(THEATERS[0]?.name || "");
  const [blockDate, setBlockDate] = useState(SHOW_DATES[0]?.id || "");
  const [blockTime, setBlockTime] = useState(THEATERS[0]?.timings?.[0] || "");
  const [blockSeat, setBlockSeat] = useState("");
  const [savingBlock, setSavingBlock] = useState(false);
  const [releasingBlockKey, setReleasingBlockKey] = useState(null);
  const [scanInput, setScanInput] = useState("");
  const [scanResult, setScanResult] = useState(null);
  const [scanning, setScanning] = useState(false);
  const scanInFlight = useRef(false);

  const isAdmin = user?.app_metadata?.role === "admin";

  useEffect(() => {
    if (!isAdmin) return;

    const fetchAllBookings = async () => {
      setLoadingData(true);
      const { data, error } = await supabase
        .from("bookings")
        .select("*")
        .eq("status", "confirmed")
        .order("created_at", { ascending: false });

      if (!error && data) {
        setAllBookings(data);
      }
      setLoadingData(false);
    };

    const fetchAdminControls = async () => {
      const [{ data: pricing }, { data: blocks }] = await Promise.all([
        supabase.from("ticket_pricing").select("price_paise").eq("singleton", true).maybeSingle(),
        supabase.from("seat_blocks").select("*").order("created_at", { ascending: false }),
      ]);
      if (pricing) setTicketPrice((Number(pricing.price_paise) / 100).toString());
      if (blocks) setSeatBlocks(blocks);
    };

    fetchAllBookings();
    fetchAdminControls();

    const channel = supabase
      .channel("admin-live-bookings")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings" },
        (payload) => {
          if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
            if (payload.new.status === "confirmed") {
              setAllBookings((prev) => [payload.new, ...prev.filter((booking) => booking.id !== payload.new.id)]);
            } else {
              setAllBookings((prev) => prev.filter((booking) => booking.id !== payload.new.id));
            }
          } else if (payload.eventType === "DELETE") {
            setAllBookings((prev) => prev.filter((b) => b.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAdmin]);

  const selectedBlockTheater = THEATERS.find((theater) => theater.name === blockTheater) || THEATERS[0];

  const scanTicket = useCallback(async (rawCode = scanInput) => {
    if (scanInFlight.current) return;
    const raw = String(rawCode || "").trim();
    let ticketToken = raw;
    try {
      if (raw.startsWith("http")) ticketToken = new URL(raw).pathname.split("/").filter(Boolean).at(-1);
    } catch {
      ticketToken = raw;
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ticketToken)) {
      setScanResult({ status: "invalid" });
      return;
    }
    scanInFlight.current = true;
    setScanning(true);
    setScanResult(null);
    const { data, error } = await supabase.functions.invoke("scan-ticket", { body: { ticketToken } });
    if (error) setScanResult({ status: "error", message: error.message });
    else setScanResult(data);
    setScanInput("");
    setScanning(false);
    scanInFlight.current = false;
  }, [scanInput]);

  const handleScanDecode = useCallback((decodedText) => {
    setScanInput(decodedText);
    void scanTicket(decodedText);
  }, [scanTicket]);

  const saveTicketPrice = async (event) => {
    event.preventDefault();
    const pricePaise = Math.round(Number(ticketPrice) * 100);
    if (!Number.isSafeInteger(pricePaise) || pricePaise < 100 || pricePaise > 10000000) {
      alert("Enter a ticket price between ₹1 and ₹100,000.");
      return;
    }
    setSavingPrice(true);
    const { error } = await supabase.from("ticket_pricing").update({
      price_paise: pricePaise,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    }).eq("singleton", true).select("price_paise").single();
    setSavingPrice(false);
    if (error) alert(`Could not save ticket price: ${error.message}`);
    else setTicketPrice((pricePaise / 100).toString());
  };

  const addSeatBlock = async (event) => {
    event.preventDefault();
    const normalizedSeat = blockSeat.trim().toUpperCase();
    if (!/^[A-H](?:[1-9]|1[0-2])$/.test(normalizedSeat)) {
      alert("Enter a valid seat label, such as A1 or H10.");
      return;
    }
    setSavingBlock(true);
    const { error } = await supabase.from("seat_blocks").insert({
      movie_title: blockMovie,
      theater_name: blockTheater,
      show_date: blockDate,
      show_time: blockTime,
      seat: normalizedSeat,
      blocked_by: user.id,
    });
    setSavingBlock(false);
    if (error) {
      alert(error.message.includes("SEAT_UNAVAILABLE")
        ? "That seat is already sold or held by a customer."
        : `Could not block seat: ${error.message}`);
      return;
    }
    setBlockSeat("");
    const { data } = await supabase.from("seat_blocks").select("*").order("created_at", { ascending: false });
    if (data) setSeatBlocks(data);
  };

  const removeSeatBlock = async (block) => {
    const blockKey = `${block.movie_title}|${block.theater_name}|${block.show_date}|${block.show_time}|${block.seat}`;
    setReleasingBlockKey(blockKey);
    const { data, error } = await supabase.from("seat_blocks").delete()
      .eq("movie_title", block.movie_title)
      .eq("theater_name", block.theater_name)
      .eq("show_date", block.show_date)
      .eq("show_time", block.show_time)
      .eq("seat", block.seat)
      .select("seat")
      .maybeSingle();
    setReleasingBlockKey(null);
    if (error) {
      alert(`Could not unblock seat ${block.seat}: ${error.message}`);
      return;
    }
    if (!data) {
      alert(`Seat ${block.seat} was not unblocked. Refresh the admin page and confirm your account still has admin access.`);
      const { data: currentBlocks } = await supabase.from("seat_blocks").select("*").order("created_at", { ascending: false });
      if (currentBlocks) setSeatBlocks(currentBlocks);
      return;
    }
    setSeatBlocks((current) => current.filter((item) => `${item.movie_title}|${item.theater_name}|${item.show_date}|${item.show_time}|${item.seat}` !== blockKey));
  };

  const handleDeleteBooking = async (rowId, seatLabel) => {
    if (!window.confirm(`Cancel and release seat ${seatLabel}?`)) return;
    const { error } = await supabase.from("bookings").delete().eq("id", rowId);
    if (error) {
      alert("Error cancelling seat: " + error.message);
    } else {
      setAllBookings((prev) => prev.filter((b) => b.id !== rowId));
    }
  };

  const handleExportCSV = () => {
    const headers = [
      "Booking ID",
      "Attendee Name",
      "Email",
      "Theater",
      "Date",
      "Showtime",
      "Seat",
      "Payment ID",
      "Amount (INR)",
    ];
    const rows = allBookings.map((b) => [
      b.booking_id,
      `"${b.customer_name || ""}"`,
      b.customer_email || "",
      `"${b.theater_name || ""}"`,
      b.show_date,
      b.show_time,
      b.seat,
      b.payment_id || "",
      b.price,
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `Code_Bookings_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Dedicated Admin Login Screen
  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center px-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-md p-8 shadow-2xl">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-rose-600/15 border border-rose-500/30 text-rose-500 mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold">Restricted area</h1>
            <p className="text-xs text-zinc-400 mt-1">
              {user ? "This account is not authorized." : "Sign in with your authorized Google account."}
            </p>
          </div>
          {user && <p className="text-center text-xs text-zinc-500">Signed in as {user.email}</p>}
        </div>
      </div>
    );
  }

  // Live Box-Office Stats
  const totalSeatsSold = allBookings.length;
  const totalRevenue = allBookings.reduce((sum, b) => sum + Number(b.price || 0), 0);
  const uniqueOrders = new Set(allBookings.map((b) => b.booking_id)).size;

  const filteredBookings = allBookings.filter(
    (b) =>
      b.customer_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.booking_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.customer_email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.seat?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-white py-6 px-3 sm:px-4 sm:py-8">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#ff5368]">
              ● Live Box Office Feed
            </span>
            <h1 className="text-2xl font-extrabold mt-0.5">
              CinePass Admin Dashboard — Code
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold px-4 py-2 rounded-lg transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#ff5368]" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold px-4 py-2 rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-rose-500" />
              Admin Sign Out
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Total Seats Sold</span>
              <Ticket className="w-4 h-4 text-rose-500" />
            </div>
            <p className="text-3xl font-black mt-2">{totalSeatsSold}</p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Gross Ticket Revenue</span>
              <IndianRupee className="w-4 h-4 text-[#ff5368]" />
            </div>
            <p className="text-3xl font-black text-[#ff5368] mt-2">₹{totalRevenue}</p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Total M-Ticket Orders</span>
              <Users className="w-4 h-4 text-[#ff5368]" />
            </div>
            <p className="text-3xl font-black mt-2">{uniqueOrders}</p>
          </div>
        </div>

        <section className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={saveTicketPrice} className="border border-zinc-800 bg-zinc-950 p-5">
            <div className="mb-4 flex items-center gap-2">
              <IndianRupee className="h-4 w-4 text-[#ff233d]" />
              <div>
                <h2 className="text-sm font-bold">Ticket price</h2>
                <p className="mt-1 text-xs text-zinc-500">Applied to new bookings. Existing reservations keep their original price.</p>
              </div>
            </div>
            <div className="flex gap-2">
              <label className="flex flex-1 items-center border border-zinc-700 bg-black px-3 text-sm text-zinc-400">
                ₹<input type="number" min="1" max="100000" step="0.01" required value={ticketPrice} onChange={(event) => setTicketPrice(event.target.value)} className="w-full bg-transparent px-2 py-2 text-white outline-none" aria-label="Ticket price in rupees" />
              </label>
              <button type="submit" disabled={savingPrice} className="inline-flex items-center gap-2 bg-[#ff1736] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#d90024] disabled:opacity-60"><Save className="h-4 w-4" />{savingPrice ? "Saving…" : "Save price"}</button>
            </div>
          </form>

          <form onSubmit={addSeatBlock} className="border border-zinc-800 bg-zinc-950 p-5">
            <div className="mb-4 flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#ff233d]" />
              <div><h2 className="text-sm font-bold">Block a seat</h2><p className="mt-1 text-xs text-zinc-500">Blocked seats are unavailable during checkout.</p></div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <select value={blockMovie} onChange={(event) => setBlockMovie(event.target.value)} className="min-w-0 border border-zinc-700 bg-black px-2 py-2 text-xs text-white outline-none focus:border-[#ff1736]">
                {MOVIES.map((movie) => <option key={movie.id} value={movie.title}>{movie.title}</option>)}
              </select>
              <select value={blockTheater} onChange={(event) => { const theater = THEATERS.find((item) => item.name === event.target.value); setBlockTheater(event.target.value); setBlockTime(theater?.timings?.[0] || ""); }} className="min-w-0 border border-zinc-700 bg-black px-2 py-2 text-xs text-white outline-none focus:border-[#ff1736]">
                {THEATERS.map((theater) => <option key={theater.id} value={theater.name}>{theater.name}</option>)}
              </select>
              <select value={blockDate} onChange={(event) => setBlockDate(event.target.value)} className="min-w-0 border border-zinc-700 bg-black px-2 py-2 text-xs text-white outline-none focus:border-[#ff1736]">
                {SHOW_DATES.map((date) => <option key={date.id} value={date.id}>{date.fullDate || date.label}</option>)}
              </select>
              <select value={blockTime} onChange={(event) => setBlockTime(event.target.value)} className="min-w-0 border border-zinc-700 bg-black px-2 py-2 text-xs text-white outline-none focus:border-[#ff1736]">
                {(selectedBlockTheater?.timings || []).map((time) => <option key={time} value={time}>{time}</option>)}
              </select>
              <input value={blockSeat} onChange={(event) => setBlockSeat(event.target.value)} placeholder="Seat (e.g. A1)" maxLength={3} className="min-w-0 border border-zinc-700 bg-black px-2 py-2 text-xs uppercase text-white outline-none placeholder:normal-case focus:border-[#ff1736]" />
              <button type="submit" disabled={savingBlock || !blockMovie || !blockTheater || !blockDate || !blockTime} className="inline-flex items-center justify-center gap-2 bg-[#ff1736] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#d90024] disabled:opacity-60"><Lock className="h-3.5 w-3.5" />{savingBlock ? "Blocking…" : "Block seat"}</button>
            </div>
          </form>
        </section>

        <section className="grid min-w-0 gap-5 border border-zinc-800 bg-zinc-950 p-3 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(260px,360px)]">
          <div>
            <div className="mb-4 flex items-center gap-2">
              <QrCode className="h-4 w-4 text-[#ff233d]" />
              <div>
                <h2 className="text-sm font-bold">Scan M-Ticket</h2>
                <p className="mt-1 text-xs text-zinc-500">A valid ticket is marked scanned immediately. A second scan is rejected.</p>
              </div>
            </div>
            <TicketScanner onDecode={handleScanDecode} />
            <form onSubmit={(event) => { event.preventDefault(); void scanTicket(); }} className="mt-4 flex max-w-sm gap-2">
              <input value={scanInput} onChange={(event) => setScanInput(event.target.value)} placeholder="Or enter ticket QR code" className="min-w-0 flex-1 border border-zinc-700 bg-black px-3 py-2 text-xs text-white outline-none focus:border-[#ff1736]" />
              <button type="submit" disabled={scanning || !scanInput} className="bg-[#ff1736] px-4 py-2 text-xs font-bold text-white disabled:opacity-60">{scanning ? "Checking…" : "Check in"}</button>
            </form>
          </div>
          <div aria-live="polite" className="flex min-h-40 items-center justify-center border border-zinc-800 bg-black p-5 text-center">
            {!scanResult ? <p className="text-xs text-zinc-500">Scan a ticket QR to check entry status.</p> : scanResult.status === "valid" ? (
              <div className="text-emerald-300"><CheckCircle2 className="mx-auto mb-2 h-8 w-8" /><p className="text-sm font-extrabold">Valid · checked in</p><p className="mt-2 text-xs">{scanResult.movie_title} · Seat {scanResult.seat}</p><p className="text-xs text-zinc-400">{scanResult.theater_name} · {scanResult.show_date} · {scanResult.show_time}</p></div>
            ) : (
              <div className="text-rose-300"><XCircle className="mx-auto mb-2 h-8 w-8" /><p className="text-sm font-extrabold">{scanResult.status === "already_scanned" ? "Already scanned" : scanResult.status === "not_confirmed" ? "Payment not confirmed" : scanResult.status === "invalid" ? "Invalid ticket" : "Scan failed"}</p>{scanResult.message && <p className="mt-1 text-xs text-zinc-400">{scanResult.message}</p>}</div>
            )}
          </div>
        </section>

        <section className="border border-zinc-800 bg-zinc-950">
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3"><div><h2 className="text-sm font-bold">Manually blocked seats</h2><p className="mt-1 text-xs text-zinc-500">{seatBlocks.length} active {seatBlocks.length === 1 ? "block" : "blocks"}</p></div></div>
          {seatBlocks.length ? <div className="divide-y divide-zinc-800">
            {seatBlocks.map((block) => {
              const blockKey = `${block.movie_title}|${block.theater_name}|${block.show_date}|${block.show_time}|${block.seat}`;
              return <div key={blockKey} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
              <div><span className="font-bold text-white">{block.seat}</span><span className="mx-2 text-zinc-600">·</span><span className="text-zinc-300">{block.movie_title}</span><span className="mx-2 text-zinc-600">·</span><span className="text-zinc-400">{block.theater_name}, {block.show_date} · {block.show_time}</span></div>
              <button type="button" onClick={() => removeSeatBlock(block)} disabled={releasingBlockKey === blockKey} className="inline-flex items-center gap-1.5 text-zinc-400 transition hover:text-[#ff5368] disabled:cursor-wait disabled:opacity-50" aria-label={`Unblock seat ${block.seat}`}><Unlock className="h-3.5 w-3.5" />{releasingBlockKey === blockKey ? "Unblocking…" : "Unblock seat"}</button>
            </div>;
            })}
          </div> : <p className="px-4 py-5 text-xs text-zinc-500">No seats are manually blocked.</p>}
        </section>

        {/* Live Attendee Table */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-bold text-sm">All Booked Seats & Attendees</h2>
            <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 w-full sm:w-72">
              <Search className="w-4 h-4 text-zinc-500 mr-2" />
              <input
                type="text"
                placeholder="Search Booking ID, Name, Phone, Seat..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="bg-transparent text-xs text-white w-full outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950 text-zinc-400 uppercase">
                <tr>
                  <th className="px-4 py-3">Booking ID</th>
                  <th className="px-4 py-3">Attendee</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Theater & Show</th>
                  <th className="px-4 py-3">Seat</th>
                  <th className="px-4 py-3">Payment ID</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {loadingData ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-zinc-400">
                      Loading live bookings...
                    </td>
                  </tr>
                ) : filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-zinc-500">
                      No matching bookings found.
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-zinc-800/40">
                      <td className="px-4 py-3 font-mono font-bold text-rose-400">
                        {b.booking_id}
                      </td>
                      <td className="px-4 py-3 font-semibold">{b.customer_name}</td>
                      <td className="px-4 py-3 text-zinc-300">{b.customer_email || "—"}</td>
                      <td className="px-4 py-3 text-zinc-400">
                        {b.theater_name} • {b.show_date} ({b.show_time})
                      </td>
                      <td className="px-4 py-3 font-bold text-white">{b.seat}</td>
                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {b.payment_id || "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[#ff5368]">
                        ₹{b.price}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteBooking(b.id, b.seat)}
                          title="Cancel & Release Seat"
                          className="text-zinc-500 hover:text-rose-500 p-1 rounded transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
