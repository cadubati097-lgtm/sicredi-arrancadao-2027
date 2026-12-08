import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";
import { parseStatus } from "@/lib/ranking";

export interface RankingRow {
  pos: number;
  name: string;
  bestMs: number;
  attempts: number;
}

async function fetchRanking(): Promise<RankingRow[]> {
  const { data, error } = await supabase.rpc("get_ranking");
  if (error) throw error;
  return (data ?? []).map((r) => ({
    pos: Number(r.pos),
    name: r.pilot_name,
    bestMs: r.best_ms,
    attempts: Number(r.attempts),
  }));
}

export async function fetchPilotStatus(name: string) {
  const { data, error } = await supabase.rpc("pilot_status", { p_name: name });
  if (error) throw error;
  return parseStatus(data);
}

/** Saves a finished pass, retrying short network drops so a pass is not lost on weak signal. */
export async function registerPass(name: string, reactionMs: number) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 700 * attempt));
    const { data, error } = await supabase.rpc("register_pass", {
      p_name: name,
      p_reaction_ms: reactionMs,
    });
    if (!error) return parseStatus(data);
    lastError = error;
    // The database refused the input; retrying cannot help.
    if (error.code && !error.code.startsWith("08")) break;
  }
  throw lastError;
}

export function useRanking() {
  return useQuery({
    queryKey: ["ranking"],
    queryFn: fetchRanking,
    refetchInterval: 20_000,
    staleTime: 1_000,
  });
}

/** Call once per page: refreshes the ranking as soon as anyone finishes a pass. */
export function useRankingLive() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      // Also the pilot's own status: a ranking reset gives every pilot their attempts back.
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["ranking"] });
        void queryClient.invalidateQueries({ queryKey: ["pilot"] });
      }, 500);
    };
    const channel = supabase
      .channel(`passes-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "passes" }, refresh)
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);
}
