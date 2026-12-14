import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Clapperboard, MapPin, Ticket, User, LogOut } from "lucide-react";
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
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#12110f]/95 text-[#f3eee6] backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8 lg:px-10">
          {/* Brand Logo */}
          <Link to="/" className="group flex shrink-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center border border-[#b84a34]/60 text-[#d48b75] transition group-hover:border-[#d48b75]">
              <Clapperboard className="h-4 w-4" />
            </div>
            <span className="text-lg font-semibold tracking-[0.16em] sm:text-xl">
              <span className="text-[#f3eee6]">CINE</span><span className="text-[#d08770]">PASS</span>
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
              to="/movie/0"
              className={`transition ${
                isActive("/movie/0")
                  ? "text-[#d08770]"
                  : "text-[#9c9389] hover:text-white"
              }`}
            >
              Movies
            </Link>
            <Link
              to="/bookings"
              className={`transition ${
                isActive("/bookings")
                  ? "text-[#d08770]"
                  : "text-[#9c9389] hover:text-white"
              }`}
            >
              My Tickets
            </Link>
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-3">
            {/* Location Pill */}
            <div className="hidden items-center gap-1.5 border-l border-white/15 pl-4 text-xs text-[#b8afa5] sm:flex">
              <MapPin className="h-3.5 w-3.5 text-[#c66a51]" />
              <span>{selectedCity}</span>
            </div>

            {/* Mobile Tickets Button */}
            <Link
              to="/bookings"
              className="flex items-center gap-1.5 text-xs text-[#b8afa5] transition hover:text-white md:hidden"
            >
              <Ticket className="h-3.5 w-3.5 text-[#c66a51]" />
              <span>Tickets</span>
            </Link>

            {/* User Profile / Sign In */}
            {user ? (
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 text-xs text-[#ded6cd]">
                  <User className="h-3.5 w-3.5 text-[#c66a51]" />
                  <span className="max-w-[90px] truncate">{displayName}</span>
                </span>
                <button
                  onClick={handleSignOut}
                  title="Sign Out"
                  className="border-l border-white/15 pl-3 text-[#9c9389] transition hover:text-[#e4a28e] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                className="border border-[#9c5341] px-4 py-2 text-xs font-medium text-[#f3eee6] transition hover:bg-[#a94632] hover:border-[#a94632] cursor-pointer"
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
