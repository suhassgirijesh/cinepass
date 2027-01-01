import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { Routes, Route, Link, useLocation, useNavigationType } from "react-router-dom";
import { supabase } from "./supabaseClient";
import Navbar from "./components/navbar";
import AppErrorBoundary from "./components/AppErrorBoundary";
import StrieveGridBadge from "./components/StrieveGridBadge";
import { PageSkeleton } from "./components/Skeletons";
import { getClampedTimeoutMs } from "./utils/scannerAccess";

const CHUNK_RETRY_KEY = "cinepass-chunk-retry-at";
const lazyRoute = (load) => lazy(() => load().then((module) => {
  try { sessionStorage.removeItem(CHUNK_RETRY_KEY); } catch { /* Storage may be disabled. */ }
  return module;
}).catch((error) => {
  const message = String(error?.message || error);
  if (/failed to fetch dynamically imported module|loading chunk|chunkloaderror/i.test(message)) {
    try {
      const lastRetry = Number(sessionStorage.getItem(CHUNK_RETRY_KEY) || 0);
      if (Date.now() - lastRetry > 60_000) {
        sessionStorage.setItem(CHUNK_RETRY_KEY, String(Date.now()));
        window.location.reload();
      }
    } catch { /* Fall through to the error boundary. */ }
  }
  throw error;
}));

const Home = lazyRoute(() => import("./pages/home"));
const MovieDetails = lazyRoute(() => import("./pages/Moviedetails"));
const SeatSelection = lazyRoute(() => import("./pages/SeatSelection"));
const MyBookings = lazyRoute(() => import("./pages/MyBookings"));
const AdminDashboard = lazyRoute(() => import("./pages/AdminDashboard"));
const Contact = lazyRoute(() => import("./pages/Contact"));
const Privacy = lazyRoute(() => import("./pages/Privacy"));
const Terms = lazyRoute(() => import("./pages/Terms"));
const Feedback = lazyRoute(() => import("./pages/Feedback"));

function RouteScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const scrollPositions = useRef(new Map());
  const currentLocationKey = useRef(location.key);

  useLayoutEffect(() => {
    scrollPositions.current.set(currentLocationKey.current, window.scrollY);
    currentLocationKey.current = location.key;

    if (location.hash) {
      document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
      return;
    }

    const scrollY = navigationType === "POP"
      ? scrollPositions.current.get(location.key) || 0
      : 0;
    const previousScrollBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, scrollY);
    document.documentElement.style.scrollBehavior = previousScrollBehavior;
  }, [location.hash, location.key, navigationType]);

  return null;
}

export default function App() {
  const [selectedCity, setSelectedCity] = useState("Bengaluru");
  const [searchQuery, setSearchQuery] = useState("");
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const location = useLocation();
  const isIsolatedFeedbackPage = location.pathname === "/feedback";
  const [scannerAccess, setScannerAccess] = useState({
    checked: false,
    userId: null,
    isScanner: false,
    expiresAt: null,
    label: null,
    expiredNotice: false,
  });
  const lastScannerCheckRef = useRef({ userId: null, at: 0 });
  const scannerUserIdRef = useRef(null);
  const isAdminUser = user?.app_metadata?.role === "admin";

  useEffect(() => {
    scannerUserIdRef.current = user?.id ?? null;
  }, [user]);

  const refreshScannerAccess = useCallback(async (force = false, markExpiredOnDenied = false) => {
    const currentUser = user;
    if (!currentUser || currentUser.app_metadata?.role === "admin") {
      lastScannerCheckRef.current = { userId: null, at: 0 };
      setScannerAccess({
        checked: true,
        userId: currentUser?.id ?? null,
        isScanner: false,
        expiresAt: null,
        label: null,
        expiredNotice: false,
      });
      return;
    }

    const now = Date.now();
    if (
      !force &&
      lastScannerCheckRef.current.userId === currentUser.id &&
      now - lastScannerCheckRef.current.at < 15_000
    ) {
      return;
    }
    lastScannerCheckRef.current = { userId: currentUser.id, at: now };

    const { data, error } = await supabase.rpc("get_my_scanner_access");
    if (scannerUserIdRef.current !== currentUser.id) return;
    if (error) {
      setScannerAccess((prev) => ({
        checked: true,
        userId: currentUser.id,
        isScanner: false,
        expiresAt: null,
        label: null,
        expiredNotice:
          markExpiredOnDenied || (prev.userId === currentUser.id && prev.isScanner),
      }));
      return;
    }

    const row = Array.isArray(data) ? data[0] : data;
    const isActive =
      Boolean(row?.is_scanner) &&
      (!row.expires_at || new Date(row.expires_at).getTime() > Date.now());

    setScannerAccess((prev) => ({
      checked: true,
      userId: currentUser.id,
      isScanner: isActive,
      expiresAt: isActive ? row.expires_at : null,
      label: isActive ? row.label : null,
      expiredNotice:
        !isActive &&
        (markExpiredOnDenied ||
          (prev.userId === currentUser.id && (prev.isScanner || prev.expiredNotice))),
    }));
  }, [user]);

  useEffect(() => {
    if (!authReady) return undefined;
    if (!user || isAdminUser) {
      lastScannerCheckRef.current = { userId: null, at: 0 };
      queueMicrotask(() => {
        setScannerAccess({
          checked: true,
          userId: user?.id ?? null,
          isScanner: false,
          expiresAt: null,
          label: null,
          expiredNotice: false,
        });
      });
      return undefined;
    }

    queueMicrotask(() => {
      void refreshScannerAccess(true);
    });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void refreshScannerAccess(false);
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [authReady, user, isAdminUser, refreshScannerAccess]);

  useEffect(() => {
    if (!scannerAccess.isScanner || !scannerAccess.expiresAt) return undefined;
    const remainingMs = new Date(scannerAccess.expiresAt).getTime() - Date.now();
    if (remainingMs <= 0) {
      queueMicrotask(() => {
        setScannerAccess((prev) => ({
          ...prev,
          isScanner: false,
          expiresAt: null,
          label: null,
          expiredNotice: true,
        }));
      });
      return undefined;
    }

    const timeoutMs = getClampedTimeoutMs(scannerAccess.expiresAt);
    const timer = window.setTimeout(() => {
      if (new Date(scannerAccess.expiresAt).getTime() <= Date.now()) {
        setScannerAccess((prev) => ({
          ...prev,
          isScanner: false,
          expiresAt: null,
          label: null,
          expiredNotice: true,
        }));
      } else {
        void refreshScannerAccess(true);
      }
    }, timeoutMs);

    return () => window.clearTimeout(timer);
  }, [scannerAccess.isScanner, scannerAccess.expiresAt, refreshScannerAccess]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return undefined;
    let timer;
    let retryTimer;
    let checking = false;
    let retryCount = 0;

    const resolveReturnedCheckout = () => {
      if (document.visibilityState !== "visible" || timer || retryTimer || checking) return;
      const redirectBookingId = sessionStorage.getItem("cinepass_payment_redirect");
      let pendingBookingId = null;
      try {
        pendingBookingId = JSON.parse(localStorage.getItem("cinepass_pending_booking") || "null")?.bookingId || null;
      } catch {
        localStorage.removeItem("cinepass_pending_booking");
      }
      if (!redirectBookingId || redirectBookingId !== pendingBookingId) return;

      timer = window.setTimeout(async () => {
        timer = null;
        if (document.visibilityState !== "visible" || checking) return;
        checking = true;
        const { data, error } = await supabase.functions.invoke("cancel-payment", {
          body: { bookingId: redirectBookingId },
        });
        checking = false;

        if (error || !["released", "paid"].includes(data?.status)) {
          retryCount += 1;
          retryTimer = window.setTimeout(() => {
            retryTimer = null;
            resolveReturnedCheckout();
          }, Math.min(30000, 5000 * retryCount));
          return;
        }

        sessionStorage.removeItem("cinepass_payment_redirect");
        if (data.status === "released") {
          try {
            if (JSON.parse(localStorage.getItem("cinepass_pending_booking") || "null")?.bookingId === redirectBookingId) {
              localStorage.removeItem("cinepass_pending_booking");
            }
          } catch {
            localStorage.removeItem("cinepass_pending_booking");
          }
          window.dispatchEvent(new CustomEvent("cinepass:checkout-released", { detail: { bookingId: redirectBookingId } }));
        } else {
          window.dispatchEvent(new CustomEvent("cinepass:checkout-paid", { detail: { bookingId: redirectBookingId } }));
        }
      }, 8000);
    };

    window.addEventListener("pageshow", resolveReturnedCheckout);
    window.addEventListener("focus", resolveReturnedCheckout);
    document.addEventListener("visibilitychange", resolveReturnedCheckout);
    resolveReturnedCheckout();
    return () => {
      window.removeEventListener("pageshow", resolveReturnedCheckout);
      window.removeEventListener("focus", resolveReturnedCheckout);
      document.removeEventListener("visibilitychange", resolveReturnedCheckout);
      if (timer) window.clearTimeout(timer);
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [authReady, user]);

  return (
    <AppErrorBoundary>
    <div className="min-h-screen bg-[#0B0B0D] text-white selection:bg-[#DC1C24] selection:text-white">
      <RouteScrollManager />
      {!isIsolatedFeedbackPage && (
        <Navbar
          selectedCity={selectedCity}
          setSelectedCity={setSelectedCity}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          user={user}
          scannerAccess={scannerAccess}
        />
      )}
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route
            path="/"
            element={<Home searchQuery={searchQuery} selectedCity={selectedCity} />}
          />
          <Route
            path="/movie/:id"
            element={<MovieDetails selectedCity={selectedCity} />}
          />
          <Route path="/seats/:id" element={<SeatSelection user={user} />} />
          <Route path="/bookings" element={authReady ? <MyBookings user={user} /> : <PageSkeleton />} />
          <Route
            path="/admin"
            element={
              authReady ? (
                <AdminDashboard
                  user={user}
                  scannerAccess={scannerAccess}
                  onRefreshScannerAccess={refreshScannerAccess}
                />
              ) : (
                <PageSkeleton />
              )
            }
          />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/feedback" element={<Feedback user={user} />} />
        </Routes>
      </Suspense>
      {!isIsolatedFeedbackPage && (
        <footer className="border-t border-white/5 px-5 py-7 text-center print:hidden">
          <div className="mx-auto flex max-w-7xl flex-col items-center gap-3.5">
            <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-zinc-400">
              <Link to="/contact" className="transition hover:text-[#ff5368]">Contact us</Link>
              <Link to="/feedback" className="transition hover:text-[#ff5368]">Feedback</Link>
              <Link to="/privacy" className="transition hover:text-[#ff5368]">Privacy Policy</Link>
              <Link to="/terms" className="transition hover:text-[#ff5368]">Terms &amp; Conditions</Link>
            </div>
            <StrieveGridBadge compact />
            <div className="text-[10px] tracking-[0.2em] text-zinc-500">CREATED BY EDITH</div>
          </div>
        </footer>
      )}
    </div>
    </AppErrorBoundary>
  );
}
