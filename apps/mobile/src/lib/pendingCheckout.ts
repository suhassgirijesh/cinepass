import AsyncStorage from "@react-native-async-storage/async-storage";

const PENDING_BOOKING_KEY = "cinepass_pending_booking";

export interface PendingCheckout {
  bookingId: string;
  redirected: boolean;
  createdAt: number;
}

export async function savePendingCheckout(bookingId: string): Promise<void> {
  const payload: PendingCheckout = {
    bookingId,
    redirected: true,
    createdAt: Date.now(),
  };
  await AsyncStorage.setItem(PENDING_BOOKING_KEY, JSON.stringify(payload));
}

export async function getPendingCheckout(): Promise<PendingCheckout | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_BOOKING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingCheckout>;
    if (typeof parsed?.bookingId !== "string" || !parsed.bookingId) {
      await AsyncStorage.removeItem(PENDING_BOOKING_KEY);
      return null;
    }
    return {
      bookingId: parsed.bookingId,
      redirected: Boolean(parsed.redirected),
      createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : Date.now(),
    };
  } catch {
    await AsyncStorage.removeItem(PENDING_BOOKING_KEY);
    return null;
  }
}

export async function clearPendingCheckout(bookingId?: string): Promise<void> {
  if (!bookingId) {
    await AsyncStorage.removeItem(PENDING_BOOKING_KEY);
    return;
  }
  const current = await getPendingCheckout();
  if (current?.bookingId === bookingId) {
    await AsyncStorage.removeItem(PENDING_BOOKING_KEY);
  }
}
