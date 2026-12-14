import { useState, useEffect } from "react";
import {
  ShieldCheck,
  Ticket,
  IndianRupee,
  Users,
  LogOut,
  Search,
  Download,
  Trash2,
} from "lucide-react";
import { supabase } from "../supabaseClient";

export default function AdminDashboard({ user }) {
  const [allBookings, setAllBookings] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loadingData, setLoadingData] = useState(true);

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

    fetchAllBookings();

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
    <div className="min-h-screen bg-zinc-950 text-white py-8 px-4">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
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
              <Download className="w-4 h-4 text-emerald-400" />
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
              <IndianRupee className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-3xl font-black text-emerald-400 mt-2">₹{totalRevenue}</p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Total M-Ticket Orders</span>
              <Users className="w-4 h-4 text-sky-400" />
            </div>
            <p className="text-3xl font-black mt-2">{uniqueOrders}</p>
          </div>
        </div>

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
                      <td className="px-4 py-3 text-right font-bold text-emerald-400">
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
