import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Clapperboard, MapPin, Ticket, Shield, User, LogOut } from "lucide-react";
import { supabase } from "../supabaseClient";
import AuthModal from "./Authmodal";

export default function Navbar({ selectedCity, user }) {
  const [showAuthModal, setShowAuthModal] = useState(false);
  const location = useLocation();

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  const displayName =
    user?.user_metadata?.full_name || user?.email?.split("@")[0];

  const isActive = (path) => location.pathname === path;

  return (
    <>
      <header className="bg-black/95 backdrop-blur-md text-white sticky top-0 z-50 border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-8 h-8 rounded-lg bg-[#DC1C24] flex items-center justify-center shadow-md shadow-[#DC1C24]/30 group-hover:scale-105 transition">
              <Clapperboard className="w-4 h-4 text-white" />
            </div>
            <span className="text-xl sm:text-2xl font-black tracking-wider">
              <span className="text-white">CINE</span>
              <span className="text-[#DC1C24]">PASS</span>
            </span>
          </Link>

          {/* Center Navigation Links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium">
            <Link
              to="/"
              className={`transition ${
                isActive("/")
                  ? "text-white font-semibold"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Home
            </Link>
            <Link
              to="/movie/0"
              className={`transition ${
                isActive("/movie/0")
                  ? "text-[#DC1C24] font-semibold"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Movies
            </Link>
            <Link
              to="/bookings"
              className={`transition ${
                isActive("/bookings")
                  ? "text-[#DC1C24] font-semibold"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              My Tickets
            </Link>
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-3">
            {/* Location Pill */}
            <div className="hidden sm:flex items-center gap-1.5 bg-zinc-950 border border-white/10 px-3 py-1.5 rounded-full text-xs text-zinc-300">
              <MapPin className="w-3.5 h-3.5 text-[#DC1C24]" />
              <span>{selectedCity}</span>
            </div>

            {/* Mobile Tickets Button */}
            <Link
              to="/bookings"
              className="md:hidden flex items-center gap-1.5 text-xs text-zinc-300 hover:text-[#DC1C24] bg-zinc-950 border border-white/10 px-3 py-1.5 rounded-full transition"
            >
              <Ticket className="w-3.5 h-3.5 text-[#DC1C24]" />
              <span>Tickets</span>
            </Link>

            {/* Admin Link */}
            <Link
              to="/admin"
              title="Admin Dashboard"
              className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white bg-zinc-950 border border-white/10 hover:border-[#DC1C24]/50 px-2.5 py-1.5 rounded-full transition"
            >
              <Shield className="w-3.5 h-3.5 text-[#DC1C24]" />
              <span className="hidden lg:inline">Admin</span>
            </Link>

            {/* User Profile / Sign In */}
            {user ? (
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 bg-zinc-950 border border-white/10 text-zinc-200 text-xs font-semibold px-3 py-1.5 rounded-full">
                  <User className="w-3.5 h-3.5 text-[#DC1C24]" />
                  <span className="max-w-[90px] truncate">{displayName}</span>
                </span>
                <button
                  onClick={handleSignOut}
                  title="Sign Out"
                  className="bg-zinc-950 border border-white/10 hover:border-[#DC1C24] text-zinc-400 hover:text-[#DC1C24] p-2 rounded-full transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                className="bg-gradient-to-r from-[#DC1C24] to-[#B91C1C] hover:from-[#EF232C] hover:to-[#DC1C24] text-white text-xs font-bold px-4 py-2 rounded-full shadow-md shadow-[#DC1C24]/30 transition cursor-pointer"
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
