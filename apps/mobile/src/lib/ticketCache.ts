import AsyncStorage from "@react-native-async-storage/async-storage";
import type { GroupedTicket } from "../types";

const TICKET_CACHE_PREFIX = "cinepass_tickets_cache_v1_";

export async function saveCachedTickets(userId: string, tickets: GroupedTicket[]): Promise<void> {
  try {
    await AsyncStorage.setItem(`${TICKET_CACHE_PREFIX}${userId}`, JSON.stringify(tickets));
  } catch {
    // Non-fatal: cache is best-effort for low-signal theatre lobbies.
  }
}

export async function getCachedTickets(userId: string): Promise<GroupedTicket[]> {
  try {
    const raw = await AsyncStorage.getItem(`${TICKET_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GroupedTicket[]) : [];
  } catch {
    return [];
  }
}

export async function clearCachedTickets(userId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(`${TICKET_CACHE_PREFIX}${userId}`);
  } catch {
    // Ignore storage cleanup errors.
  }
}
