import { createClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

// Startup ENV check — values are never printed, only presence
console.log("[Sage ENV CHECK]", {
  supabaseUrl: !!url && url.startsWith("https://"),
  supabaseKey: !!key && key.startsWith("eyJ"),
});

export const supabaseConfigured =
  url.startsWith("https://") && key.startsWith("eyJ");

const safeUrl = supabaseConfigured ? url : "https://placeholder.supabase.co";
const safeKey = supabaseConfigured
  ? key
  : "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJwbGFjZWhvbGRlciJ9.placeholder";

export const supabase = createClient(safeUrl, safeKey);
