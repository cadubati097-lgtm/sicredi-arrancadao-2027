import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Whether the signed-in user may reset the ranking, and how many passes a reset would archive. */
export const getPresenterAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const role = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (role.error) throw new Error("Não foi possível verificar a permissão.");
    if (role.data !== true) return { allowed: false, passes: 0 };
    const active = await context.supabase
      .from("passes")
      .select("id", { count: "exact", head: true })
      .is("archived_at", null);
    return { allowed: true, passes: active.count ?? 0 };
  });

/** Archives every current pass. The database function refuses anyone who is not an admin. */
export const resetRanking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const role = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (role.error || role.data !== true) return { ok: false, archived: 0 };
    const { data, error } = await context.supabase.rpc("reset_ranking");
    if (error) {
      console.error("reset_ranking failed", error);
      return { ok: false, archived: 0 };
    }
    return { ok: true, archived: data ?? 0 };
  });
