import { useState, useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import { supabase } from "./supabaseClient";
import Navbar from "./components/navbar";
import Home from "./pages/home";
import MovieDetails from "./pages/MovieDetails";
import SeatSelection from "./pages/SeatSelection";
import MyBookings from "./pages/MyBookings";
import AdminDashboard from "./pages/AdminDashboard";

export default function App() {
  const [selectedCity, setSelectedCity] = useState("Bengaluru");
  const [searchQuery, setSearchQuery] = useState("");
  const [user, setUser] = useState(null);
  const [bookings, setBookings] = useState([]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (!session?.user) {
        setBookings([]);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-white selection:bg-[#DC1C24] selection:text-white">
      <Navbar
        selectedCity={selectedCity}
        setSelectedCity={setSelectedCity}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        user={user}
      />
      <Routes>
        <Route
          path="/"
          element={<Home searchQuery={searchQuery} selectedCity={selectedCity} />}
        />
        <Route
          path="/movie/:id"
          element={<MovieDetails selectedCity={selectedCity} />}
        />
        <Route
          path="/seats/:id"
          element={
            <SeatSelection
              bookings={bookings}
              setBookings={setBookings}
              user={user}
            />
          }
        />
        <Route
          path="/bookings"
          element={<MyBookings bookings={bookings} user={user} />}
        />
        <Route path="/admin" element={<AdminDashboard user={user} />} />
      </Routes>
    </div>
  );
}