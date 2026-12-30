import "react-native-url-polyfill/auto";
import { AppState, Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";

const CHUNK_SIZE = 1800;

function sanitizeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, "_");
}

async function getNativeItem(rawKey: string): Promise<string | null> {
  const key = sanitizeKey(rawKey);
  const countRaw = await SecureStore.getItemAsync(`${key}.chunks`);
  if (!countRaw) {
    return SecureStore.getItemAsync(key);
  }
  const count = Number(countRaw);
  if (!Number.isInteger(count) || count <= 0) return null;
  const parts: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const chunk = await SecureStore.getItemAsync(`${key}.chunk.${i}`);
    if (chunk === null) return null;
    parts.push(chunk);
  }
  return parts.join("");
}

async function removeNativeItem(rawKey: string): Promise<void> {
  const key = sanitizeKey(rawKey);
  const countRaw = await SecureStore.getItemAsync(`${key}.chunks`);
  if (countRaw) {
    const count = Number(countRaw);
    if (Number.isInteger(count) && count > 0) {
      for (let i = 0; i < count; i += 1) {
        await SecureStore.deleteItemAsync(`${key}.chunk.${i}`);
      }
    }
    await SecureStore.deleteItemAsync(`${key}.chunks`);
  }
  await SecureStore.deleteItemAsync(key);
}

async function setNativeItem(rawKey: string, value: string): Promise<void> {
  const key = sanitizeKey(rawKey);
  await removeNativeItem(key);
  if (value.length <= CHUNK_SIZE) {
    await SecureStore.setItemAsync(key, value);
    return;
  }
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += CHUNK_SIZE) {
    chunks.push(value.slice(i, i + CHUNK_SIZE));
  }
  for (let i = 0; i < chunks.length; i += 1) {
    await SecureStore.setItemAsync(`${key}.chunk.${i}`, chunks[i]);
  }
  await SecureStore.setItemAsync(`${key}.chunks`, String(chunks.length));
}

const secureStorageAdapter = {
  getItem: (key: string) =>
    Platform.OS === "web"
      ? Promise.resolve(typeof localStorage !== "undefined" ? localStorage.getItem(key) : null)
      : getNativeItem(key),
  setItem: (key: string, value: string) =>
    Platform.OS === "web"
      ? Promise.resolve(typeof localStorage !== "undefined" ? localStorage.setItem(key, value) : undefined)
      : setNativeItem(key, value),
  removeItem: (key: string) =>
    Platform.OS === "web"
      ? Promise.resolve(typeof localStorage !== "undefined" ? localStorage.removeItem(key) : undefined)
      : removeNativeItem(key),
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || "";
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabasePublishableKey || "sb_publishable_missing",
  {
    auth: {
      storage: secureStorageAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
