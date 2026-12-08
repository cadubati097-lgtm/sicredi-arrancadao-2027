import { Medal, Trophy } from "lucide-react";

import { useRanking } from "@/hooks/use-ranking";
import { RANKING_SIZE, cleanName, formatMs, patent } from "@/lib/ranking";

export function Ranking({ highlight }: { highlight?: string | null }) {
  const { data, isLoading, isError } = useRanking();
  const me = highlight ? cleanName(highlight).toLowerCase() : null;
  return (
    <div className="ranking">
      <div className="ranking-heading">
        <Trophy size={16} />
        <strong>TOP {RANKING_SIZE}</strong>
        <span className="ranking-live">AO VIVO</span>
      </div>
      {isLoading ? (
        <p className="ranking-empty">Carregando ranking…</p>
      ) : isError && !data ? (
        <p className="ranking-empty">Não foi possível carregar o ranking. Tentando de novo…</p>
      ) : !data?.length ? (
        <p className="ranking-empty">Nenhum tempo válido ainda. Seja o primeiro!</p>
      ) : (
        <ol className="ranking-list">
          {data.map((row) => {
            const rank = patent(row.pos);
            return (
              <li
                key={`${row.pos}-${row.name}`}
                className={`${rank ? `patent-${rank.tone}` : ""} ${
                  me === row.name.toLowerCase() ? "is-me" : ""
                }`}
              >
                <span className="ranking-pos">
                  {rank ? <Medal size={18} aria-hidden /> : null}
                  {row.pos}º
                </span>
                <span className="ranking-name">
                  {row.name}
                  {rank ? <small>{rank.label}</small> : null}
                </span>
                <span className="ranking-time">{formatMs(row.bestMs)} s</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
