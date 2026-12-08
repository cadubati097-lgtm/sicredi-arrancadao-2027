// Runs in the sign-in hook, before the user has a session, so it needs the service-role client.
// An unused invitation for the signed-in email grants its role once; a used one never grants again.
export async function redeemInvitations(user: { id: string; email?: string | null }) {
  const email = user.email?.trim().toLowerCase();
  if (!email) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("invitations")
    .select("id, email, role")
    .is("used_at", null);
  if (error) throw error;
  for (const invite of data.filter((row) => row.email.trim().toLowerCase() === email)) {
    const granted = await supabaseAdmin
      .from("user_roles")
      .upsert(
        { user_id: user.id, role: invite.role },
        { onConflict: "user_id,role", ignoreDuplicates: true },
      );
    if (granted.error) throw granted.error;
    const used = await supabaseAdmin
      .from("invitations")
      .update({ used_at: new Date().toISOString() })
      .eq("id", invite.id);
    if (used.error) throw used.error;
  }
}
