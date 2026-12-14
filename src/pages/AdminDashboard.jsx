import { useState, useEffect } from "react";
import {
  ShieldCheck,
  Lock,
  Mail,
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
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [allBookings, setAllBookings] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loadingData, setLoadingData] = useState(true);

  const allowedAdminEmail = (import.meta.env.VITE_ADMIN_EMAIL || "").toLowerCase();
  const isAdmin =
    Boolean(user?.email) &&
    allowedAdminEmail !== "" &&
    user.email.toLowerCase() === allowedAdminEmail;

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    if (adminEmail.trim().toLowerCase() !== allowedAdminEmail) {
      setAuthLoading(false);
      setAuthError("Access denied. This email is not authorized as a CinePass Admin.");
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: adminEmail.trim(),
      password: adminPassword,
    });

    setAuthLoading(false);
    if (error) {
      setAuthError(error.message);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;

    const fetchAllBookings = async () => {
      setLoadingData(true);
      const { data, error } = await supabase
        .from("bookings")
        .select("*")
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
          if (payload.eventType === "INSERT") {
            setAllBookings((prev) => [payload.new, ...prev]);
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
      "Phone",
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
      b.customer_phone,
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
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center px-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-md p-8 shadow-2xl">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-rose-600/15 border border-rose-500/30 text-rose-500 mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold">CinePass Admin Portal</h1>
            <p className="text-xs text-zinc-400 mt-1">
              Restricted access for show organizers & box-office managers
            </p>
          </div>

          {user && !isAdmin && (
            <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs p-3 rounded-lg mb-4 flex items-center justify-between gap-2">
              <span>
                Signed in as <strong>{user.email || user.phone}</strong> (Not Admin)
              </span>
              <button
                type="button"
                onClick={() => supabase.auth.signOut()}
                className="underline font-semibold shrink-0 cursor-pointer"
              >
                Switch Account
              </button>
            </div>
          )}

          {authError && (
            <div className="bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs px-3.5 py-2.5 rounded-lg mb-4">
              {authError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} autoComplete="off" className="space-y-4">
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
              <input
                type="email"
                name="cinepass_admin_email"
                autoComplete="off"
                required
                placeholder="Admin Email Address"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 focus:border-rose-500 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white outline-none"
              />
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
              <input
                type="password"
                name="cinepass_admin_pass"
                autoComplete="new-password"
                required
                placeholder="Admin Password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 focus:border-rose-500 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold py-2.5 rounded-lg shadow-lg shadow-rose-600/25 transition cursor-pointer"
            >
              {authLoading ? "Verifying Admin..." : "Sign In to Admin Dashboard"}
            </button>
          </form>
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
      b.customer_phone?.includes(searchTerm) ||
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
                  <th className="px-4 py-3">Phone</th>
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
                      <td className="px-4 py-3 text-zinc-300">{b.customer_phone}</td>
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