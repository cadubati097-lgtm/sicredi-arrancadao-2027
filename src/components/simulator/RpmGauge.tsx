import gaugeImage from "@/assets/gauge-final.png.asset.json";
import type { EngineState } from "@/lib/engine-audio";

const CX = 523;
const CY = 320;
const START_ANGLE = 150;
const SWEEP = 240;

function needleTip(length: number, angle: number) {
  const rad = (angle - 90) * (Math.PI / 180);
  return { x: CX + length * Math.cos(rad), y: CY + length * Math.sin(rad) };
}

export function RpmGauge({ engine }: { engine: EngineState }) {
  const tip = needleTip(
    236,
    START_ANGLE + (Math.max(0, Math.min(10000, engine.rpm)) / 10000) * SWEEP,
  );
  return (
    <div className={`rpm-gauge ${engine.limiter ? "at-limiter" : ""}`}>
      <svg
        viewBox="0 0 863 768"
        role="img"
        aria-label={`Conta-giros: ${Math.round(engine.rpm)} RPM${engine.limiter ? ", corte de giro" : ""}`}
      >
        <image href={gaugeImage.url} width="863" height="768" />
        <line className="gauge-needle-shadow" x1={CX} y1={CY} x2={tip.x} y2={tip.y} />
        <line className="gauge-needle" x1={CX} y1={CY} x2={tip.x} y2={tip.y} />
        <circle className="gauge-hub" cx={CX} cy={CY} r="24" />
      </svg>
    </div>
  );
}
