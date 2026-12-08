import { Maximize, Medal, Minimize, Trophy } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import eventLogo from "@/assets/sicredi-event-logo.png.asset.json";

import { useRanking } from "@/hooks/use-ranking";
import { RANKING_SIZE, cleanName, formatMs, patent } from "@/lib/ranking";

export function Ranking({
  highlight,
  boardAction,
}: {
  highlight?: string | null;
  /** Shown only on the big screen, tucked in a corner (presenters' controls). */
  boardAction?: ReactNode;
}) {
  const { data, isLoading, isError } = useRanking();
  const me = highlight ? cleanName(highlight).toLowerCase() : null;
  // Big-screen mode: the ranking alone fills the display, for mirroring on the event screen.
  const boardRef = useRef<HTMLDivElement>(null);
  const [board, setBoard] = useState(false);
  useEffect(() => {
    const onChange = () => setBoard(document.fullscreenElement === boardRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleBoard = () => {
    const el = boardRef.current;
    if (!el) return;
    if (board) {
      if (document.fullscreenElement === el) void document.exitFullscreen().catch(() => undefined);
      setBoard(false);
      return;
    }
    // Browsers without element fullscreen (iPhone) still get the ranking covering the page.
    setBoard(true);
    void el.requestFullscreen?.().catch(() => undefined);
  };
  return (
    <div ref={boardRef} className={`ranking ${board ? "is-board" : ""}`}>
      {board && (
        <div className="board-header">
          <img src={eventLogo.url} alt="Sicredi" />
          <div>
            <strong>Arrancadão 2027</strong>
            <span>Melhores tempos de reação</span>
          </div>
        </div>
      )}
      <div className="ranking-heading">
        <Trophy size={16} />
        <strong>TOP {RANKING_SIZE}</strong>
        <span className="ranking-live">AO VIVO</span>
        <button type="button" className="board-toggle" onClick={toggleBoard}>
          {board ? <Minimize size={14} aria-hidden /> : <Maximize size={14} aria-hidden />}
          {board ? "Sair do telão" : "Telão"}
        </button>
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
      {board && boardAction ? <div className="board-action">{boardAction}</div> : null}
    </div>
  );
}
