import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import type { User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { clearPendingCheckout, getPendingCheckout } from "../lib/pendingCheckout";
import { configureGoogleSignIn, signOutEverywhere } from "../lib/auth";
import { clearCachedTickets } from "../lib/ticketCache";

interface CheckoutResolutionEvent {
  bookingId: string;
  status: "released" | "paid";
  timestamp: number;
}

interface ScannerAccessRow {
  is_admin?: boolean | null;
  is_scanner?: boolean | null;
  expires_at?: string | null;
  label?: string | null;
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isScanner: boolean;
  canScan: boolean;
  scannerExpiresAt: string | null;
  scannerLabel: string | null;
  checkingScannerAccess: boolean;
  refreshScannerAccess: () => Promise<boolean>;
  authSheetOpen: boolean;
  openAuthSheet: () => void;
  closeAuthSheet: () => void;
  signOut: () => Promise<void>;
  lastCheckoutEvent: CheckoutResolutionEvent | null;
  reconcilePendingCheckout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const [lastCheckoutEvent, setLastCheckoutEvent] = useState<CheckoutResolutionEvent | null>(null);

  const [isScanner, setIsScanner] = useState(false);
  const [scannerExpiresAt, setScannerExpiresAt] = useState<string | null>(null);
  const [scannerLabel, setScannerLabel] = useState<string | null>(null);
  const [checkingScannerAccess, setCheckingScannerAccess] = useState(false);
  const scannerCheckInFlightRef = useRef(false);

  const isAdmin = user?.app_metadata?.role === "admin";
  const canScan = isAdmin || isScanner;

  const clearScannerState = useCallback(() => {
    setIsScanner(false);
    setScannerExpiresAt(null);
    setScannerLabel(null);
  }, []);

  const refreshScannerAccess = useCallback(async (): Promise<boolean> => {
    if (!isSupabaseConfigured || !user) {
      clearScannerState();
      return false;
    }
    if (isAdmin) {
      setIsScanner(false);
      setScannerExpiresAt(null);
      setScannerLabel(null);
      return true;
    }
    if (scannerCheckInFlightRef.current) return false;
    scannerCheckInFlightRef.current = true;
    setCheckingScannerAccess(true);

    try {
      const { data, error } = await supabase.rpc("get_my_scanner_access");
      if (error || !data) {
        return false;
      }
      const row: ScannerAccessRow | undefined = Array.isArray(data) ? data[0] : data;
      const expiresAt = typeof row?.expires_at === "string" ? row.expires_at : null;
      const notExpired = !expiresAt || new Date(expiresAt).getTime() > Date.now();
      const granted = Boolean((row?.is_scanner || row?.is_admin) && notExpired);

      if (granted && !row?.is_admin) {
        setIsScanner(true);
        setScannerExpiresAt(expiresAt);
        setScannerLabel(typeof row?.label === "string" ? row.label : null);
      } else {
        clearScannerState();
      }
      return Boolean(row?.is_admin || granted);
    } catch {
      return false;
    } finally {
      setCheckingScannerAccess(false);
      scannerCheckInFlightRef.current = false;
    }
  }, [user, isAdmin, clearScannerState]);

  useEffect(() => {
    configureGoogleSignIn();
    if (!isSupabaseConfigured) return undefined;

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
      if (session?.user) {
        setAuthSheetOpen(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Check temporary scanner grant on login / user change and whenever app returns to foreground.
  useEffect(() => {
    if (!authReady) return undefined;
    if (!user) {
      clearScannerState();
      return undefined;
    }
    void refreshScannerAccess();

    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshScannerAccess();
      }
    });

    return () => appStateSub.remove();
  }, [authReady, user, refreshScannerAccess, clearScannerState]);

  // Automatically revoke temp scanner UI right when expires_at passes.
  useEffect(() => {
    if (!isScanner || !scannerExpiresAt) return undefined;
    const msLeft = new Date(scannerExpiresAt).getTime() - Date.now();
    if (msLeft <= 0) {
      clearScannerState();
      return undefined;
    }
    const timeout = setTimeout(() => {
      void refreshScannerAccess();
    }, Math.min(msLeft + 500, 2_147_000_000));
    return () => clearTimeout(timeout);
  }, [isScanner, scannerExpiresAt, clearScannerState, refreshScannerAccess]);

  const reconcilePendingCheckout = useCallback(async () => {
    if (!isSupabaseConfigured || !user) return;
    const pending = await getPendingCheckout();
    if (!pending?.bookingId || !pending.redirected) return;

    const { data, error } = await supabase.functions.invoke("cancel-payment", {
      body: { bookingId: pending.bookingId },
    });
    if (error || !["released", "paid"].includes(data?.status)) return;

    if (data.status === "released") {
      await clearPendingCheckout(pending.bookingId);
      setLastCheckoutEvent({
        bookingId: pending.bookingId,
        status: "released",
        timestamp: Date.now(),
      });
    } else {
      setLastCheckoutEvent({
        bookingId: pending.bookingId,
        status: "paid",
        timestamp: Date.now(),
      });
    }
  }, [user]);

  useEffect(() => {
    if (!authReady || !user) return undefined;
    const timer = setTimeout(() => {
      void reconcilePendingCheckout();
    }, 3000);

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void reconcilePendingCheckout();
      }
    });

    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [authReady, user, reconcilePendingCheckout]);

  const openAuthSheet = useCallback(() => setAuthSheetOpen(true), []);
  const closeAuthSheet = useCallback(() => setAuthSheetOpen(false), []);

  const signOut = useCallback(async () => {
    const previousUserId = user?.id;
    clearScannerState();
    await signOutEverywhere();
    if (previousUserId) {
      await clearCachedTickets(previousUserId);
    }
  }, [user?.id, clearScannerState]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      isAdmin,
      isScanner,
      canScan,
      scannerExpiresAt,
      scannerLabel,
      checkingScannerAccess,
      refreshScannerAccess,
      authSheetOpen,
      openAuthSheet,
      closeAuthSheet,
      signOut,
      lastCheckoutEvent,
      reconcilePendingCheckout,
    }),
    [
      user,
      authReady,
      isAdmin,
      isScanner,
      canScan,
      scannerExpiresAt,
      scannerLabel,
      checkingScannerAccess,
      refreshScannerAccess,
      authSheetOpen,
      openAuthSheet,
      closeAuthSheet,
      signOut,
      lastCheckoutEvent,
      reconcilePendingCheckout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
