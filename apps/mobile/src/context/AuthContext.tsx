import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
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

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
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

  const signOut = useCallback(async () => {
    const previousUserId = user?.id;
    await signOutEverywhere();
    if (previousUserId) {
      await clearCachedTickets(previousUserId);
    }
  }, [user?.id]);

  const isAdmin = user?.app_metadata?.role === "admin";

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        authSheetOpen,
        openAuthSheet: () => setAuthSheetOpen(true),
        closeAuthSheet: () => setAuthSheetOpen(false),
        signOut,
        lastCheckoutEvent,
        reconcilePendingCheckout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
