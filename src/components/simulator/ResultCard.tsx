import { Trophy } from "lucide-react";

import eventLogo from "@/assets/sicredi-event-logo.png.asset.json";
import { Button } from "@/components/ui/button";
import {
  MAX_ATTEMPTS,
  RANKING_SIZE,
  attemptsLeft,
  formatMs,
  patent,
  type PassOutcome,
} from "@/lib/ranking";

export interface PassCard {
  reactionMs: number;
  state: "saving" | "saved" | "error";
  pos: number | null;
  outcome: PassOutcome;
  attempts: number;
}

interface Props {
  pilot: string;
  card: PassCard;
  onNext: () => void;
  onRanking: () => void;
  onRetry: () => void;
}

export function ResultCard({ pilot, card, onNext, onRanking, onRetry }: Props) {
  const fouled = card.reactionMs < 0;
  const placed = card.outcome === "placed";
  const rank = placed ? patent(card.pos) : null;
  const left = attemptsLeft(card.attempts);
  return (
    <div className="game-overlay result-overlay" role="dialog" aria-label="Resultado da largada">
      <div
        className={`result-card ${fouled ? "is-foul" : ""} ${rank ? `patent-${rank.tone}` : ""}`}
      >
        <img src={eventLogo.url} alt="Sicredi" />
        <span className="result-pilot">{pilot}</span>
        <span className="result-label">{fouled ? "LARGADA QUEIMADA" : "TEMPO DE REAÇÃO"}</span>
        <strong className="result-time">
          {formatMs(card.reactionMs)}
          <small>s</small>
        </strong>
        <div className="result-rank" aria-live="polite">
          {card.state === "saving" ? (
            "Salvando sua largada…"
          ) : card.state === "error" ? (
            "Sem conexão: a largada ainda não foi salva."
          ) : card.outcome === "none" ? (
            "Sem classificação · faça uma largada válida"
          ) : card.outcome === "outside" ? (
            "Fora dos melhores tempos"
          ) : card.outcome === "holding" ? (
            `Seu melhor tempo segue no Top ${RANKING_SIZE}`
          ) : (
            <>
              <Trophy size={18} aria-hidden />
              <b>{card.pos}º lugar</b>
              {rank ? <em>{rank.label}</em> : null}
            </>
          )}
        </div>
        {card.state === "saved" && (
          <span className="result-attempts">
            Tentativa {card.attempts} de {MAX_ATTEMPTS}
            {left === 0 ? " · tentativas encerradas" : ""}
          </span>
        )}
        <div className="result-actions">
          {card.state === "error" ? (
            <Button size="lg" onClick={onRetry}>
              Tentar salvar de novo
            </Button>
          ) : (
            <>
              {left > 0 && (
                <Button size="lg" disabled={card.state === "saving"} onClick={onNext}>
                  Próxima largada
                </Button>
              )}
              <Button
                size="lg"
                variant={left > 0 ? "outline" : "default"}
                disabled={card.state === "saving"}
                onClick={onRanking}
              >
                Ver ranking
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
