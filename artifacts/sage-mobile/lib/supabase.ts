import { createClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
const keyLooksPublic = key.startsWith("eyJ") || key.startsWith("sb_publishable_");

// Startup ENV check — values are never printed, only presence
console.log("[Sage ENV CHECK]", {
  supabaseUrl: !!url && url.startsWith("https://"),
  supabaseKey: !!key && keyLooksPublic,
});

export const supabaseConfigured =
  url.startsWith("https://") && keyLooksPublic;

const safeUrl = supabaseConfigured ? url : "https://placeholder.supabase.co";
const safeKey = supabaseConfigured
  ? key
  : "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJwbGFjZWhvbGRlciJ9.placeholder";

export const supabase = createClient(safeUrl, safeKey);
