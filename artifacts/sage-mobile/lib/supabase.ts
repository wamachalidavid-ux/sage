import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, Platform } from "react-native";
import { createClient } from "@supabase/supabase-js";

export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
const keyLooksPublic = supabaseKey.startsWith("eyJ") || supabaseKey.startsWith("sb_publishable_");

// Startup ENV check — values are never printed, only presence
console.log("[Sage ENV CHECK]", {
  supabaseUrl: !!supabaseUrl && supabaseUrl.startsWith("https://"),
  supabaseKey: !!supabaseKey && keyLooksPublic,
});

export const supabaseConfigured =
  supabaseUrl.startsWith("https://") && keyLooksPublic;

const safeUrl = supabaseConfigured ? supabaseUrl : "https://placeholder.supabase.co";
const safeKey = supabaseConfigured
  ? supabaseKey
  : "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJwbGFjZWhvbGRlciJ9.placeholder";

export const supabase = createClient(safeUrl, safeKey, {
  auth: {
    ...(Platform.OS !== "web" ? { storage: AsyncStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") {
      supabase.auth.startAutoRefresh();
      return;
    }
    supabase.auth.stopAutoRefresh();
  });
}

export async function getAuthenticatedFunctionHeaders(contentType = true): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (contentType) headers["Content-Type"] = "application/json";
  if (!supabaseConfigured) return headers;

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const accessToken = session?.access_token?.trim();
  if (!accessToken) {
    throw new Error("Please sign in again to continue.");
  }

  headers.apikey = supabaseKey;
  headers.Authorization = `Bearer ${accessToken}`;
  return headers;
}
