import { MAX_ATTEMPTS, bestTime, formatMs } from "@/lib/ranking";

/** Summary shown once a pilot has used every attempt: each pass and the best valid one. */
export function PilotPlaque({ times }: { times: number[] }) {
  const best = bestTime(times);
  return (
    <dl className="pilot-plaque" aria-label="Seus tempos">
      {Array.from({ length: MAX_ATTEMPTS }, (_, i) => {
        const ms = times[i];
        return (
          <div key={i} className={ms !== undefined && ms < 0 ? "is-foul" : ""}>
            <dt>Tempo {i + 1}</dt>
            <dd>
              {ms === undefined ? "—" : `${formatMs(ms)} s`}
              {ms !== undefined && ms < 0 ? <small>queimou</small> : null}
            </dd>
          </div>
        );
      })}
      <div className="is-best">
        <dt>Melhor tempo</dt>
        <dd>{best === null ? "—" : `${formatMs(best)} s`}</dd>
      </div>
    </dl>
  );
}
