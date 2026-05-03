import { fetch } from "expo/fetch";
import { getAuthenticatedFunctionHeaders, supabase, supabaseConfigured, supabaseUrl } from "@/lib/supabase";

async function readJsonSafe(response: Response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function deleteCurrentAccount() {
  if (!supabaseConfigured) {
    return { mode: "local" as const };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { mode: "local" as const };
  }

  const headers = await getAuthenticatedFunctionHeaders();
  const response = await fetch(`${supabaseUrl}/functions/v1/delete-account`, {
    method: "POST",
    headers,
    body: JSON.stringify({}),
  });
  const data = await readJsonSafe(response);

  if (!response.ok) {
    throw new Error(
      data?.error ??
        "We could not securely delete your account right now. Please try again shortly."
    );
  }

  return {
    mode: "remote" as const,
    deletedUserId: data?.deletedUserId as string | undefined,
  };
}
