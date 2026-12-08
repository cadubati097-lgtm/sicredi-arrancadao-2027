import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Check,
  Flag,
  Gamepad2,
  History,
  Maximize,
  Minimize,
  RotateCcw,
  Smartphone,
  Settings2,
  Target,
  Timer,
  Trash2,
  Trophy,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import eventLogo from "@/assets/sicredi-event-logo.png.asset.json";
import { PilotGate } from "@/components/simulator/PilotGate";
import { PilotPlaque } from "@/components/simulator/PilotPlaque";
import { Ranking } from "@/components/simulator/Ranking";
import { ResetRanking } from "@/components/simulator/ResetRanking";
import { ResultCard, type PassCard } from "@/components/simulator/ResultCard";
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
import { fetchPilotStatus, registerPass, useRankingLive } from "@/hooks/use-ranking";
import { engineState } from "@/lib/engine";
import { checkAdminKey, readAdminKey } from "@/lib/admin-key";
import {
  MAX_ATTEMPTS,
  RANKING_SIZE,
  attemptsLeft,
  formatMs,
  isRanked,
  passOutcome,
  toReactionMs,
} from "@/lib/ranking";
import {
  MAX_DELAY,
  MIN_DELAY,
  advance,
  holdLaunch,
  idleRun,
  readPad,
  releaseLaunch,
  treeLights,
  type PadButtons,
  type Run,
} from "@/lib/tree";

const TITLE = "Arrancadão Sicredi 2027 — Simulador de arrancada";
const DESCRIPTION =
  "Arrancadão Sicredi 2027: pinheiro Sportsman e conta-giros, no celular ou com controle de PS5.";
const SHARE_DESCRIPTION =
  "Treino de largada do Arrancadão Sicredi 2027 com pinheiro Sportsman e suporte ao DualSense.";

export const Route = createFileRoute("/")({
  // `livre` is the presenters' practice mode: no name, nothing saved. It only opens with the
  // secret code of the admin link (`chave`).
  validateSearch: (s: Record<string, unknown>): { livre?: boolean; chave?: string } => {
    const chave = readAdminKey(s["chave"]);
    return {
      ...(s["livre"] === true || s["livre"] === "true" ? { livre: true } : {}),
      ...(chave ? { chave } : {}),
    };
  },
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

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: "landscape") => Promise<void>;
};

// Phones only allow landscape lock while in fullscreen; where it is refused the rotate hint covers it.
async function lockLandscape() {
  const orientation = screen.orientation as LockableOrientation | undefined;
  await orientation?.lock?.("landscape").catch(() => undefined);
}

const PILOT_STORAGE = "arrancadao-pilot";

const NO_INPUT: Record<InputSource, boolean> = { keyboard: false, pointer: false, gamepad: false };

function Index() {
  const [run, setRun] = useState<Run>(() => idleRun());
  const runRef = useRef(run);
  const [now, setNow] = useState(0);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const attemptCount = useRef(0);
  const [padStatus, setPadStatus] = useState<PadStatus>("none");
  const layoutRef = useRef<HTMLElement | null>(null);
  const [presenting, setPresenting] = useState(false);

  const exitPresentation = useCallback(async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    (screen.orientation as ScreenOrientation | undefined)?.unlock?.();
    setPresenting(false);
  }, []);

  const enterPresentation = useCallback(async () => {
    setPresenting(true);
    const el = layoutRef.current;
    if (el?.requestFullscreen) await el.requestFullscreen().catch(() => undefined);
    await lockLandscape();
  }, []);

  // Phones get a tap-to-start screen: browsers only allow fullscreen after a touch.
  const [savedName, setSavedName] = useState("");
  useEffect(() => {
    try {
      setSavedName(localStorage.getItem(PILOT_STORAGE) ?? "");
    } catch {
      // Private browsing can block storage; the pilot just types the name again.
    }
  }, []);

  // Pilot identity and ranking. The database is the source of truth for attempts.
  const queryClient = useQueryClient();
  useRankingLive();
  const [pilot, setPilot] = useState<string | null>(null);
  const pilotRef = useRef(pilot);
  pilotRef.current = pilot;
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [card, setCard] = useState<PassCard | null>(null);
  const [rankingOpen, setRankingOpen] = useState(false);
  const pilotStatus = useQuery({
    queryKey: ["pilot", pilot],
    queryFn: () => fetchPilotStatus(pilot ?? ""),
    enabled: pilot !== null,
    refetchInterval: 20_000,
  });
  const used = pilotStatus.data?.attempts ?? 0;
  const left = attemptsLeft(used);

  // Presenters' practice: asked for by the link, granted only when its secret code is right.
  const { livre = false, chave } = Route.useSearch();
  const navigate = useNavigate();
  const access = useQuery({
    queryKey: ["admin-access", chave],
    queryFn: () => checkAdminKey(chave ?? ""),
    enabled: livre && !!chave,
    retry: false,
  });
  const free = livre && !!chave && access.data === true;
  const freeRef = useRef(free);
  freeRef.current = free;
  const refused = livre && (!chave || access.isError || access.data === false);
  useEffect(() => {
    if (refused) void navigate({ to: "/apresentadores", search: chave ? { chave } : {} });
  }, [refused, navigate, chave]);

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
  // No launch input while a dialog or overlay is up, or once the attempts are used.
  const blockedRef = useRef(true);
  blockedRef.current =
    helpOpen ||
    rankingOpen ||
    (livre ? !free : pilot === null || card !== null || left === 0);

  const commit = useCallback((next: Run) => {
    runRef.current = next;
    setRun(next);
    setNow(performance.now());
  }, []);

  const inputs = useRef({ ...NO_INPUT });
  const holding = useRef(false);

  const reset = useCallback(() => {
    inputs.current = { ...NO_INPUT };
    holding.current = false;
    commit(idleRun());
  }, [commit]);

  const savePass = useCallback(
    async (reactionMs: number) => {
      const name = pilotRef.current;
      if (!name) return;
      setCard((c) => ({
        reactionMs,
        state: "saving",
        pos: null,
        outcome: "none",
        attempts: c?.attempts ?? 0,
      }));
      try {
        const result = await registerPass(name, reactionMs);
        queryClient.setQueryData(["pilot", name], result);
        void queryClient.invalidateQueries({ queryKey: ["ranking"] });
        // Not saved means this name already used every attempt on another device.
        setCard(
          result.saved
            ? {
                reactionMs,
                state: "saved",
                pos: result.pos,
                outcome: passOutcome(result.times, result.pos),
                attempts: result.attempts,
              }
            : null,
        );
      } catch {
        setCard({ reactionMs, state: "error", pos: null, outcome: "none", attempts: 0 });
      }
    },
    [queryClient],
  );

  const enterGame = useCallback(
    async (name: string) => {
      // Must run inside the tap: browsers refuse fullscreen after an await.
      void enterPresentation();
      setGateBusy(true);
      setGateError(null);
      try {
        await queryClient.fetchQuery({
          queryKey: ["pilot", name],
          queryFn: () => fetchPilotStatus(name),
          staleTime: 0,
        });
        try {
          localStorage.setItem(PILOT_STORAGE, name);
        } catch {
          // Storage blocked: nothing to remember.
        }
        setSavedName(name);
        setAttempts([]);
        attemptCount.current = 0;
        reset();
        setPilot(name);
      } catch {
        setGateError("Sem conexão. Confira a internet e tente de novo.");
      } finally {
        setGateBusy(false);
      }
    },
    [enterPresentation, queryClient, reset],
  );

  const changePilot = useCallback(() => {
    setRankingOpen(false);
    setCard(null);
    setSavedName("");
    setPilot(null);
    reset();
  }, [reset]);

  const setInput = useCallback(
    (source: InputSource, down: boolean) => {
      if (down && blockedRef.current) return;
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
      if (!freeRef.current) void savePass(toReactionMs(reaction));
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
    [commit, savePass],
  );

  // Touch input for the two-step button. Native listeners so preventDefault really stops the
  // long-press menu, text selection and zoom; a touch the system takes over (screenshot or
  // navigation gesture) aborts the run instead of counting as a release.
  const twoStepRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const el = twoStepRef.current;
    const layout = layoutRef.current;
    if (!el || !layout) return;
    let touchId: number | null = null;
    const onStart = (e: TouchEvent) => {
      e.preventDefault();
      const touch = e.changedTouches[0];
      if (touchId !== null || !touch) return;
      touchId = touch.identifier;
      setInput("pointer", true);
    };
    const finish = (e: TouchEvent, cancelled: boolean) => {
      if (e.cancelable) e.preventDefault();
      if (!Array.from(e.changedTouches).some((t) => t.identifier === touchId)) return;
      touchId = null;
      if (cancelled) reset();
      else setInput("pointer", false);
    };
    const onEnd = (e: TouchEvent) => finish(e, false);
    const onCancel = (e: TouchEvent) => finish(e, true);
    // Stray fingers on the scene must not select, zoom, scroll or open menus.
    const guard = (e: Event) => {
      const target = e.target instanceof Element ? e.target : null;
      if (e.cancelable && target?.closest(".scene-section") && !target.closest("button"))
        e.preventDefault();
    };
    const noMenu = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(".scene-section")) e.preventDefault();
    };
    const block = (e: Event) => {
      if (e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchstart", onStart, { passive: false });
    el.addEventListener("touchmove", block, { passive: false });
    el.addEventListener("touchend", onEnd, { passive: false });
    el.addEventListener("touchcancel", onCancel, { passive: false });
    layout.addEventListener("touchstart", guard, { passive: false });
    layout.addEventListener("touchmove", guard, { passive: false });
    layout.addEventListener("contextmenu", noMenu);
    layout.addEventListener("gesturestart", block);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", block);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onCancel);
      layout.removeEventListener("touchstart", guard);
      layout.removeEventListener("touchmove", guard);
      layout.removeEventListener("contextmenu", noMenu);
      layout.removeEventListener("gesturestart", block);
    };
  }, [setInput, reset]);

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
      if (!blockedRef.current) {
        if ((buttons.reset && !prev.reset) || (buttons.start && !prev.start)) reset();
        if (!pad && inputs.current.gamepad) reset();
        else if (pad) setInput("gamepad", buttons.launch);
        const next = advance(runRef.current, t);
        if (next !== runRef.current) commit(next);
      }
      prev = buttons;
      // Re-render only while lights or the gauge are moving; idle screens cost nothing.
      const phase = runRef.current.phase;
      if (phase === "prestaged" || phase === "countdown") setNow(t);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const onKeyDown = (e: KeyboardEvent) => {
      if (blockedRef.current || e.repeat || e.target instanceof HTMLInputElement) return;
      if (["Space", "Enter", "KeyR"].includes(e.code)) e.preventDefault();
      if (e.code === "Space") setInput("keyboard", true);
      if (e.code === "Enter" || e.code === "KeyR") reset();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        setInput("keyboard", false);
      }
    };
    // Phones fire blur on their own (fullscreen, notifications); only a held key needs it.
    const onBlur = () => {
      if (inputs.current.keyboard) reset();
    };
    const onHide = () => {
      if (document.hidden) reset();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [setInput, commit, reset]);

  const valid = attempts.filter((a) => a.reaction >= 0);
  const best = valid.length ? Math.min(...valid.map((a) => a.reaction)) : null;
  const average = valid.length
    ? valid.reduce((sum, a) => sum + a.reaction, 0) / valid.length
    : null;
  const fouled = run.reaction !== null && run.reaction < 0;
  const isGreen = run.phase === "countdown" && now >= run.greenAt;
  const engine = engineState(run, now);
  const lights = treeLights(run, now);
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
          <TreeScene lights={lights} />
          {pilot && (
            <div className="pilot-chip">
              <strong>{pilot}</strong>
              <span>
                Tentativa {Math.min(used + 1, MAX_ATTEMPTS)} de {MAX_ATTEMPTS}
              </span>
            </div>
          )}
          {free && (
            <div className="pilot-chip">
              <strong>Treino livre</strong>
              <span>Não vale para o ranking</span>
            </div>
          )}
          <RpmGauge engine={engine} />
          <div className="touch-controls">
            <button
              type="button"
              className="reset-button"
              aria-label="Ver ranking"
              onClick={() => {
                reset();
                setRankingOpen(true);
              }}
            >
              <Trophy size={18} />
              TOP {RANKING_SIZE}
            </button>
            <button
              type="button"
              className="reset-button"
              aria-label="Reiniciar largada"
              onClick={reset}
            >
              <RotateCcw size={18} />
              RESET
            </button>
            <button
              type="button"
              ref={twoStepRef}
              className={`two-step-button ${holding.current ? "held" : ""}`}
              aria-label="Two-step: segure para alinhar e solte para largar"
              onPointerDown={(e) => {
                // Fingers are handled by the native touch listeners above.
                if (e.pointerType === "touch") return;
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Capture only keeps a dragged mouse on the button.
                }
                setInput("pointer", true);
              }}
              onPointerUp={(e) => {
                if (e.pointerType !== "touch") setInput("pointer", false);
              }}
              onPointerCancel={(e) => {
                if (e.pointerType !== "touch") reset();
              }}
            >
              <strong>TWO-STEP</strong>
              <span>{holding.current ? "Solte no verde" : "Segure"}</span>
            </button>
          </div>
          <div className="rotate-hint" aria-hidden={!presenting}>
            <Smartphone size={44} />
            <strong>Deite o celular</strong>
            <span>O jogo funciona com a tela na horizontal.</span>
          </div>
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

        {livre && !free && (
          <div className="game-overlay" role="status">
            <p>Verificando acesso…</p>
          </div>
        )}
        {free && rankingOpen && (
          <div className="game-overlay ranking-overlay" role="dialog" aria-label="Ranking">
            <div className="ranking-side">
              <img src={eventLogo.url} alt="Sicredi" />
              <span className="result-pilot">Treino livre</span>
              <p>Suas largadas não entram no ranking.</p>
              <Button size="lg" onClick={() => setRankingOpen(false)}>
                Voltar ao jogo
              </Button>
            </div>
            <Ranking boardAction={<ResetRanking adminKey={chave ?? ""} />} />
          </div>
        )}
        {!livre && pilot === null && (
          <PilotGate
            key={savedName}
            initialName={savedName}
            busy={gateBusy}
            error={gateError}
            onSubmit={(name) => void enterGame(name)}
          />
        )}
        {pilot !== null && card !== null && !rankingOpen && (
          <ResultCard
            pilot={pilot}
            card={card}
            onNext={() => {
              setCard(null);
              reset();
            }}
            onRanking={() => setRankingOpen(true)}
            onRetry={() => void savePass(card.reactionMs)}
          />
        )}
        {pilot !== null && (rankingOpen || (left === 0 && card === null)) && (
          <div className="game-overlay ranking-overlay" role="dialog" aria-label="Ranking">
            <div className="ranking-side">
              <img src={eventLogo.url} alt="Sicredi" />
              <span className="result-pilot">{pilot}</span>
              {pilotStatus.data?.bestMs != null ? (
                <p>
                  Seu melhor tempo: <b>{formatMs(pilotStatus.data.bestMs)} s</b>
                  {isRanked(pilotStatus.data.pos)
                    ? ` · ${pilotStatus.data.pos}º lugar`
                    : " · fora dos melhores tempos"}
                </p>
              ) : (
                <p>Você ainda não tem largada válida.</p>
              )}
              {left === 0 && pilotStatus.data ? (
                <PilotPlaque times={pilotStatus.data.times} />
              ) : null}
              {left === 0 ? (
                <p>Você usou suas {MAX_ATTEMPTS} tentativas. Obrigado por participar!</p>
              ) : (
                <Button
                  size="lg"
                  onClick={() => {
                    setRankingOpen(false);
                    setCard(null);
                    reset();
                  }}
                >
                  Voltar ao jogo · {left} {left === 1 ? "tentativa" : "tentativas"}
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={changePilot}>
                Trocar piloto
              </Button>
            </div>
            <Ranking highlight={pilot} />
          </div>
        )}
      </section>

      <section className="ranking-section">
        <Ranking highlight={pilot} {...(free ? { boardAction: <ResetRanking adminKey={chave ?? ""} /> } : {})} />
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
