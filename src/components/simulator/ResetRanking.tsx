import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RotateCcw } from "lucide-react";
import { useState } from "react";

import { resetRanking } from "@/lib/presenters.functions";

/**
 * Presenters' reset, shown inside the big-screen ranking. The confirmation is inline because a
 * dialog would render outside the fullscreen element and stay hidden. The server checks the role.
 */
export function ResetRanking() {
  const queryClient = useQueryClient();
  const reset = useServerFn(resetRanking);
  const [asking, setAsking] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const failed = "Não foi possível zerar o ranking. Tente de novo.";
  const mutation = useMutation({
    mutationFn: () => reset(),
    onSuccess: (result) => {
      setStatus(result.ok ? "Ranking zerado." : failed);
      void queryClient.invalidateQueries({ queryKey: ["ranking"] });
      void queryClient.invalidateQueries({ queryKey: ["presenter-access"] });
    },
    onError: () => setStatus(failed),
  });

  if (asking) {
    return (
      <div className="board-reset-confirm" role="group" aria-label="Zerar os tempos?">
        <span>Zerar os tempos?</span>
        <button
          type="button"
          className="is-danger"
          onClick={() => {
            setAsking(false);
            mutation.mutate();
          }}
        >
          Sim, zerar
        </button>
        <button type="button" onClick={() => setAsking(false)}>
          Cancelar
        </button>
      </div>
    );
  }
  return (
    <>
      {status ? (
        <span role="status" className="board-reset-status">
          {status}
        </span>
      ) : null}
      <button
        type="button"
        className="board-reset"
        aria-label="Zerar tempos"
        title="Zerar tempos"
        disabled={mutation.isPending}
        onClick={() => setAsking(true)}
      >
        <RotateCcw size={16} aria-hidden />
      </button>
    </>
  );
}
