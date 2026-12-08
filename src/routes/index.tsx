import { createFileRoute } from "@tanstack/react-router";
import {
  Check,
  Flag,
  Gamepad2,
  History,
  Maximize,
  Minimize,
  Settings2,
  Target,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import eventLogo from "@/assets/sicredi-event-logo.png.asset.json";
import { RpmGauge } from "@/components/simulator/RpmGauge";
import { TreeScene } from "@/components/simulator/TreeScene";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EngineAudio, engineState } from "@/lib/engine-audio";
import {
  MAX_DELAY,
  MIN_DELAY,
  advance,
  holdLaunch,
  idleRun,
  readPad,
  releaseLaunch,
  type PadButtons,
  type Run,
} from "@/lib/tree";

const TITLE = "Arrancadão Sicredi 2027 — Simulador de arrancada";
const DESCRIPTION =
  "Arrancadão Sicredi 2027: pinheiro Sportsman, conta-giros e som de arrancada com controle de PS5.";
const SHARE_DESCRIPTION =
  "Treino de largada do Arrancadão Sicredi 2027 com pinheiro Sportsman e suporte ao DualSense.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Arrancadão Sicredi 2027" },
      { property: "og:description", content: SHARE_DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type InputSource = "keyboard" | "pointer" | "gamepad";
type PadStatus = "none" | "standard" | "unsupported";

interface Attempt {
  id: number;
  reaction: number;
  time: string;
}

const NO_INPUT: Record<InputSource, boolean> = { keyboard: false, pointer: false, gamepad: false };

function Index() {
  const [run, setRun] = useState<Run>(() => idleRun());
  const runRef = useRef(run);
  const [now, setNow] = useState(0);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const attemptCount = useRef(0);
  const [padStatus, setPadStatus] = useState<PadStatus>("none");
  const audio = useRef<EngineAudio | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const unlockAudio = useCallback(() => {
    if (!soundOnRef.current) return;
    const engine = audio.current ?? new EngineAudio();
    audio.current = engine;
    void engine.unlock();
  }, []);

  const toggleSound = useCallback(() => {
    const next = !soundOnRef.current;
    soundOnRef.current = next;
    setSoundOn(next);
    if (next) unlockAudio();
    else audio.current?.setMuted(true);
  }, [unlockAudio]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) void audio.current?.suspend();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void audio.current?.destroy();
    };
  }, []);

  const layoutRef = useRef<HTMLElement | null>(null);
  const [presenting, setPresenting] = useState(false);

  const exitPresentation = useCallback(async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    setPresenting(false);
  }, []);

  const enterPresentation = useCallback(async () => {
    unlockAudio();
    setPresenting(true);
    const el = layoutRef.current;
    if (el?.requestFullscreen) await el.requestFullscreen().catch(() => undefined);
  }, [unlockAudio]);

  useEffect(() => {
    const onFullscreen = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") void exitPresentation();
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("keydown", onKey);
    };
  }, [exitPresentation]);

  const [helpOpen, setHelpOpen] = useState(false);
  const helpOpenRef = useRef(helpOpen);
  helpOpenRef.current = helpOpen;

  const commit = useCallback((next: Run) => {
    runRef.current = next;
    setRun(next);
    audio.current?.update(engineState(next, performance.now()));
  }, []);

  const inputs = useRef({ ...NO_INPUT });
  const holding = useRef(false);

  const reset = useCallback(() => {
    inputs.current = { ...NO_INPUT };
    holding.current = false;
    audio.current?.stop();
    commit(idleRun());
  }, [commit]);

  const setInput = useCallback(
    (source: InputSource, down: boolean) => {
      inputs.current[source] = down;
      const held = inputs.current.keyboard || inputs.current.pointer || inputs.current.gamepad;
      if (held === holding.current) return;
      holding.current = held;
      const t = performance.now();
      if (held) {
        commit(holdLaunch(runRef.current, t, MIN_DELAY + Math.random() * (MAX_DELAY - MIN_DELAY)));
        return;
      }
      const next = releaseLaunch(runRef.current, t);
      if (next === runRef.current) return;
      commit(next);
      if (next.reaction === null) return;
      const reaction = next.reaction;
      attemptCount.current += 1;
      const id = attemptCount.current;
      setAttempts((list) => [
        {
          id,
          reaction,
          time: new Date().toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        },
        ...list,
      ]);
    },
    [commit],
  );

  useEffect(() => {
    let frame = 0;
    let prev: PadButtons = { launch: false, stage: false, start: false, reset: false };
    let lastStatus: PadStatus = "none";
    const tick = (t: number) => {
      const pad = Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.connected) ?? null;
      const status: PadStatus = pad
        ? pad.mapping === "standard"
          ? "standard"
          : "unsupported"
        : "none";
      if (status !== lastStatus) {
        lastStatus = status;
        setPadStatus(status);
      }
      const buttons = readPad(pad);
      if (!helpOpenRef.current) {
        if ((buttons.reset && !prev.reset) || (buttons.start && !prev.start)) reset();
        if (!pad && inputs.current.gamepad) reset();
        else setInput("gamepad", buttons.launch);
        const next = advance(runRef.current, t);
        if (next !== runRef.current) commit(next);
      }
      prev = buttons;
      audio.current?.update(engineState(runRef.current, t), !helpOpenRef.current);
      setNow(t);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const onKeyDown = (e: KeyboardEvent) => {
      if (helpOpenRef.current || e.repeat || e.target instanceof HTMLInputElement) return;
      if (["Space", "Enter", "KeyR"].includes(e.code)) e.preventDefault();
      if (e.code === "Space" || e.code === "Enter") unlockAudio();
      if (e.code === "Space") setInput("keyboard", true);
      if (e.code === "Enter" || e.code === "KeyR") reset();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        setInput("keyboard", false);
      }
    };
    const onBlur = () => reset();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [setInput, commit, reset, unlockAudio]);

  const valid = attempts.filter((a) => a.reaction >= 0);
  const best = valid.length ? Math.min(...valid.map((a) => a.reaction)) : null;
  const average = valid.length
    ? valid.reduce((sum, a) => sum + a.reaction, 0) / valid.length
    : null;
  const fouled = run.reaction !== null && run.reaction < 0;
  const isGreen = run.phase === "countdown" && now >= run.greenAt;
  const engine = engineState(run, now);
  const status =
    run.phase === "result"
      ? fouled
        ? "LARGADA QUEIMADA"
        : "LARGADA VÁLIDA"
      : isGreen
        ? "VERDE · LARGUE"
        : run.phase === "countdown"
          ? "SEQUÊNCIA ATIVA"
          : run.phase === "prestaged"
            ? "PRÉ-STAGE"
            : run.phase === "staged"
              ? "ALINHADO"
              : "AGUARDANDO";
  const reactionText =
    run.reaction === null
      ? "—.———"
      : `${run.reaction < 0 ? "−" : ""}${Math.abs(run.reaction).toFixed(3)}`;
  const tone = run.reaction === null ? "" : fouled ? "danger" : "success";
  const count = String(attempts.length).padStart(2, "0");

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Zap size={31} strokeWidth={2.4} />
          </div>
          <div>
            <div className="brand-name">
              REACTION<span>LAB</span>
            </div>
            <div className="brand-sub">DRAG RACING / TREINO DE REAÇÃO</div>
          </div>
        </div>
        <div className="top-actions">
          <div className="controller-status">
            <span className={`status-dot ${padStatus === "standard" ? "connected" : ""}`} />
            <Gamepad2 size={18} />
            <span>
              {padStatus === "standard"
                ? "Controle conectado"
                : padStatus === "unsupported"
                  ? "Controle sem mapeamento padrão"
                  : "Controle não conectado"}
            </span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={soundOn ? "Desativar som do motor" : "Ativar som do motor"}
            title={soundOn ? "Som do motor ativado" : "Ativar som do motor"}
            onClick={toggleSound}
          >
            {soundOn ? <Volume2 /> : <VolumeX />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Configurar controle"
            title="Controle e comandos"
            onClick={() => setHelpOpen(true)}
          >
            <Settings2 />
          </Button>
        </div>
      </header>

      <section className="page-title">
        <div>
          <div className="eyebrow">
            <span>●</span> MODO TREINO
          </div>
          <h1 className="event-page-title">
            <img src={eventLogo.url} alt="Sicredi" />
            Arrancadão 2027
          </h1>
          <div className="subtitle">Pinheiro Sportsman · Treino de largada</div>
        </div>
        <div className="session">SESSÃO 01 / TREINO LIVRE</div>
      </section>

      <section
        ref={layoutRef}
        className={`training-layout ${presenting ? "presentation-mode" : ""}`}
        aria-label="Simulador de pinheiro"
      >
        <div className="scene-section">
          <div className="scene-heading">
            <Target size={13} /> PINHEIRO DE ARRANCADA <span className="live-label">3D</span>
          </div>
          <div className="scene-status">{status}</div>
          <TreeScene run={run} now={now} />
          <RpmGauge engine={engine} />
          <div className={`presentation-reaction ${tone}`} aria-live="polite">
            <span>REAÇÃO</span>
            <strong>
              {reactionText}
              <small>s</small>
            </strong>
          </div>
        </div>

        <aside className="result-panel">
          <div className="section-label">TEMPO DE REAÇÃO</div>
          <div className={`reaction-number ${tone}`}>
            {reactionText}
            <small>s</small>
          </div>
          <div
            className={`reaction-state ${fouled ? "danger" : run.phase === "result" ? "success" : ""}`}
          >
            {run.phase === "result"
              ? fouled
                ? "Queimou a largada"
                : "Largada válida"
              : "Aguardando sua largada"}
          </div>
          <div className="stats-grid">
            <div>
              <div className="section-label">MELHOR TEMPO</div>
              <strong className={best === null ? "" : "success"}>
                {best === null ? "—" : best.toFixed(3)}{" "}
                <span className="text-xs text-muted-foreground">s</span>
              </strong>
            </div>
            <div>
              <div className="section-label">MÉDIA</div>
              <strong>
                {average === null ? "—" : average.toFixed(3)}{" "}
                <span className="text-xs text-muted-foreground">s</span>
              </strong>
            </div>
          </div>
          <div className="settings-heading">
            <div className="section-label">CONFIGURAÇÃO DO TREINO</div>
            <Settings2 size={13} className="text-muted-foreground" />
          </div>
          <div className="setting-row">
            <span>Tipo de pinheiro</span>
            <strong>Sportsman</strong>
          </div>
          <div className="setting-row">
            <span>Intervalo entre luzes</span>
            <strong className="font-mono">0,500 s</strong>
          </div>
          <div className="setting-row">
            <span>Reação perfeita</span>
            <strong className="font-mono">0,000 s</strong>
          </div>
          <div className="setting-row">
            <span>Tentativas</span>
            <strong className="font-mono">{count}</strong>
          </div>
          <div className="mode-label">
            <Check size={13} /> Treino livre · sem limite
          </div>
        </aside>

        <div className="action-bar">
          <div className="action-info">
            <div className="action-mark">
              {run.phase === "result" ? <Flag size={19} /> : <Target size={19} />}
            </div>
            <div>
              <strong>
                {run.phase === "result"
                  ? fouled
                    ? "Antecipou o sinal verde."
                    : "Boa largada. Vamos de novo?"
                  : run.phase === "countdown"
                    ? isGreen
                      ? "Pista livre."
                      : "Concentre-se no pinheiro."
                    : "Pronto para a próxima largada?"}
              </strong>
              <span>
                {run.phase === "result"
                  ? `Tentativa ${String(attemptCount.current).padStart(2, "0")} concluída`
                  : run.phase === "countdown"
                    ? "Cronometragem ativa"
                    : "Sportsman · sequência de três amarelas"}
              </span>
            </div>
          </div>
          <div className="action-buttons">
            <Button
              variant="outline"
              size="icon"
              aria-label={presenting ? "Sair da tela cheia" : "Apresentar em tela cheia"}
              title={presenting ? "Sair da tela cheia · Esc" : "Apresentar em tela cheia"}
              onClick={() => {
                void (presenting ? exitPresentation() : enterPresentation());
              }}
            >
              {presenting ? <Minimize /> : <Maximize />}
            </Button>
          </div>
        </div>
      </section>

      <section className="history">
        <div className="history-heading">
          <h2>
            <History size={16} className="text-muted-foreground" /> Últimas largadas{" "}
            <span>{count}</span>
          </h2>
          <Button
            variant="ghost"
            size="sm"
            disabled={attempts.length === 0}
            onClick={() => setAttempts([])}
          >
            <Trash2 /> Limpar
          </Button>
        </div>
        <table className="history-table">
          <thead>
            <tr>
              <th>TENTATIVA</th>
              <th>REAÇÃO</th>
              <th>HORÁRIO</th>
              <th>RESULTADO</th>
            </tr>
          </thead>
          <tbody>
            {attempts.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty">
                  Nenhuma largada nesta sessão.
                </td>
              </tr>
            ) : (
              attempts.slice(0, 5).map((a) => (
                <tr key={a.id}>
                  <td>#{String(a.id).padStart(2, "0")}</td>
                  <td className={a.reaction < 0 ? "danger" : "success"}>
                    {a.reaction.toFixed(3)} s
                  </td>
                  <td className="text-muted-foreground">{a.time}</td>
                  <td className={a.reaction < 0 ? "danger" : "success"}>
                    {a.reaction < 0 ? "QUEIMADA" : "VÁLIDA"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <footer className="footer">
        <div className="control-legend">
          <span>
            <Gamepad2 size={15} /> DUALSENSE
          </span>
          <span>
            <kbd>OPTIONS</kbd> Preparar
          </span>
          <span>
            <kbd>R2</kbd> Segurar / soltar
          </span>
          <span>
            <kbd>□</kbd> Reiniciar
          </span>
        </div>
        <span className="flex items-center gap-2">
          <Timer size={13} /> PRECISÃO EM MILISSEGUNDOS
        </span>
      </footer>

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Controle e comandos</DialogTitle>
            <DialogDescription>DualSense do PlayStation 5</DialogDescription>
          </DialogHeader>
          <div className="connection-note">
            Conecte o controle por USB ou Bluetooth e pressione qualquer botão com esta página
            aberta. Use Chrome ou Edge atualizado. O controle precisa ser reconhecido com mapeamento
            padrão pelo navegador; recursos adaptativos e vibração não fazem parte deste treino.
            Para ouvir o motor usando somente o controle, clique uma vez no botão de volume antes de
            começar.
          </div>
          <div className="mapping-list">
            <span>
              <strong>R2 / Espaço segurado</strong> · Alinhar
            </span>
            <span>
              <strong>OPTIONS / Enter</strong> · Preparar
            </span>
            <span>
              <strong>Soltar R2 / Espaço</strong> · Largar
            </span>
            <span>
              <strong>□ / R</strong> · Reiniciar
            </span>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
