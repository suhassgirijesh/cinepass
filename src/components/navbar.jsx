import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Clapperboard, MapPin, Ticket, User, LogOut, QrCode } from "lucide-react";
import { supabase } from "../supabaseClient";
import AuthModal from "./Authmodal";

export default function Navbar({ selectedCity, user, scannerAccess }) {
  const [showAuthModal, setShowAuthModal] = useState(false);
  const location = useLocation();

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  const displayName =
    user?.user_metadata?.full_name || user?.email?.split("@")[0];

  const isActive = (path) => location.pathname === path;
  const showTempScannerLink = Boolean(
    user &&
    user.app_metadata?.role !== "admin" &&
    scannerAccess?.userId === user.id &&
    scannerAccess?.isScanner
  );

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-white/10 bg-black/95 text-white backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-8 sm:py-3.5 lg:px-10">
          {/* Brand Logo */}
          <Link to="/" className="group flex shrink-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center border border-[#ff1736]/70 text-[#ff5368] transition group-hover:border-[#ff5368]">
              <Clapperboard className="h-4 w-4" />
            </div>
            <span className="text-lg font-semibold tracking-[0.16em] sm:text-xl">
              <span className="text-white">CINE</span><span className="text-[#ff233d]">PASS</span>
            </span>
          </Link>

          {/* Center Navigation Links */}
          <nav className="hidden items-center gap-8 text-sm md:flex">
            <Link
              to="/"
              className={`transition ${
                isActive("/")
                  ? "text-[#f3eee6]"
                  : "text-[#9c9389] hover:text-white"
              }`}
            >
              Home
            </Link>
            <Link
              to="/#movies"
              className={`transition ${
                isActive("/")
                  ? "text-[#ff5368]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Movies
            </Link>
            <Link
              to="/bookings"
              className={`transition ${
                isActive("/bookings")
                  ? "text-[#ff5368]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              My Tickets
            </Link>
            <Link
              to="/contact"
              className={`transition ${
                isActive("/contact") ? "text-[#ff5368]" : "text-zinc-400 hover:text-white"
              }`}
            >
              Contact
            </Link>
            {showTempScannerLink && (
              <Link
                to="/admin"
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                  isActive("/admin")
                    ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                }`}
              >
                <QrCode className="h-3.5 w-3.5" />
                Scan Tickets
              </Link>
            )}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Location Pill */}
            <div className="hidden items-center gap-1.5 border-l border-white/15 pl-4 text-xs text-zinc-400 sm:flex">
              <MapPin className="h-3.5 w-3.5 text-[#ff233d]" />
              <span>{selectedCity}</span>
            </div>

            {showTempScannerLink && (
              <Link
                to="/admin"
                className="flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20 md:hidden"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>Scan</span>
              </Link>
            )}

            {/* Mobile Tickets Button */}
            <Link
              to="/bookings"
              className="flex items-center gap-1.5 text-xs text-zinc-400 transition hover:text-white md:hidden"
            >
              <Ticket className="h-3.5 w-3.5 text-[#ff233d]" />
              <span>Tickets</span>
            </Link>

            {/* User Profile / Sign In */}
            {user ? (
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 text-xs text-zinc-200">
                  <User className="h-3.5 w-3.5 text-[#ff233d]" />
                  <span className="hidden max-w-[90px] truncate sm:inline">{displayName}</span>
                </span>
                <button
                  onClick={handleSignOut}
                  title="Sign Out"
                  className="border-l border-white/15 pl-3 text-zinc-400 transition hover:text-[#ff5368] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                className="border border-[#ff1736] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#ff1736] cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />
    </>
  );
}
