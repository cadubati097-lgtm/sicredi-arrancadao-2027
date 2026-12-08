import { supabase } from "@/integrations/supabase/client";

/** The secret code carried by the admin link (`?chave=`). Anything odd counts as no code. */
export function readAdminKey(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const key = value.trim();
  return key.length >= 8 && key.length <= 64 ? key : undefined;
}

/** Asks the database whether the code opens the admin area. */
export async function checkAdminKey(key: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("admin_key_valid", { p_key: key });
  if (error) throw error;
  return data === true;
}

/** Archives every current pass. The database function refuses a wrong code. */
export async function resetRankingWithKey(key: string): Promise<void> {
  const { error } = await supabase.rpc("reset_ranking_with_key", { p_key: key });
  if (error) throw error;
}
