import limiterSound from "@/assets/corte-r2.wav.asset.json";
import launchSound from "@/assets/largada-r2.wav.asset.json";
import type { Run } from "./tree";

const LIMITER_RPM = 7800;
const MAX_RPM = 8500;

export interface EngineState {
  rpm: number;
  load: number;
  limiter: boolean;
}

export function engineState(run: Run, now: number): EngineState {
  if (run.phase === "idle" || run.phase === "result" || run.phase === "staged")
    return { rpm: 0, load: 0, limiter: false };
  const heldSince = run.stageAt - 500;
  const seconds = Math.max(0, now - heldSince) / 1000;
  const wave = Math.cos(seconds * Math.PI * 2 * 12);
  return {
    rpm: Math.max(7000, Math.min(MAX_RPM, LIMITER_RPM + 700 * wave)),
    load: 0.72 + 0.28 * Math.max(0, wave),
    limiter: true,
  };
}

type SoundMode = "silent" | "limiter" | "acceleration" | "release";

function soundFor(engine: EngineState): { mode: SoundMode; rate: number; gain: number } {
  if (engine.load <= 0 || engine.rpm <= 0) return { mode: "silent", rate: 1, gain: 0 };
  if (engine.limiter || engine.rpm >= MAX_RPM) return { mode: "limiter", rate: 1, gain: 0.8 };
  const t = Math.min(1, engine.rpm / MAX_RPM);
  return { mode: "acceleration", rate: 0.65 + 0.35 * t, gain: 0.25 + 0.5 * t };
}

export class EngineAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private bus: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private launchBuffer: AudioBuffer | null = null;
  private loading: Promise<void> | null = null;
  private source: AudioBufferSourceNode | null = null;
  private mode: SoundMode = "silent";
  private muted = false;
  private destroyed = false;

  async unlock() {
    if (this.destroyed) return;
    if (!this.context) {
      const ctx = new AudioContext();
      this.context = ctx;
      this.bus = ctx.createGain();
      this.master = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.ratio.value = 20;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.1;
      this.bus.gain.value = 0;
      this.master.gain.value = 0;
      this.bus.connect(this.master);
      this.master.connect(compressor);
      compressor.connect(ctx.destination);
      this.loading = this.loadRecordings(ctx);
    }
    if (this.context.state === "suspended") await this.context.resume();
    if ((!this.buffer || !this.launchBuffer) && !this.loading)
      this.loading = this.loadRecordings(this.context);
    this.setMuted(this.muted);
    await this.loading;
  }

  private async loadRecordings(ctx: AudioContext) {
    try {
      const load = async (url: string) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Áudio indisponível: ${res.status}`);
        return ctx.decodeAudioData(await res.arrayBuffer());
      };
      const [limiter, launch] = await Promise.all([load(limiterSound.url), load(launchSound.url)]);
      if (!this.destroyed) {
        this.buffer = limiter;
        this.launchBuffer = launch;
      }
    } catch (error) {
      console.error("Falha ao carregar som do motor", error);
      this.loading = null;
    }
  }

  update(engine: EngineState, active = true) {
    const ctx = this.context;
    const bus = this.bus;
    if (!ctx || !bus || !this.buffer || ctx.state !== "running") return;
    const sound = soundFor(engine);
    if (!active || document.hidden || this.muted) {
      this.stop();
      return;
    }
    if (sound.mode === "silent") {
      if (this.mode === "acceleration" || this.mode === "limiter") this.playRelease();
      return;
    }
    if (this.mode !== sound.mode || !this.source) {
      this.stop();
      const source = ctx.createBufferSource();
      source.buffer = this.buffer;
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = this.buffer.duration;
      source.connect(bus);
      source.start();
      this.source = source;
      this.mode = sound.mode;
    }
    const t = ctx.currentTime;
    this.source?.playbackRate.setTargetAtTime(sound.rate, t, 0.03);
    bus.gain.setTargetAtTime(sound.gain, t, 0.006);
  }

  private playRelease() {
    const ctx = this.context;
    const bus = this.bus;
    if (!ctx || !bus || !this.launchBuffer) return;
    this.stop();
    const source = ctx.createBufferSource();
    source.buffer = this.launchBuffer;
    source.loop = false;
    source.connect(bus);
    const duration = this.launchBuffer.duration;
    this.source = source;
    this.mode = "release";
    const t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(0.8, t);
    bus.gain.setValueAtTime(0.8, t + Math.max(0, duration - 0.08));
    bus.gain.linearRampToValueAtTime(0, t + duration);
    source.onended = () => {
      source.disconnect();
      if (this.source === source) {
        this.source = null;
        this.mode = "silent";
      }
    };
    source.start();
  }

  stop() {
    if (this.source) this.source.onended = null;
    this.source?.stop();
    this.source?.disconnect();
    this.source = null;
    this.mode = "silent";
    if (this.context && this.bus) {
      this.bus.gain.cancelScheduledValues(this.context.currentTime);
      this.bus.gain.setTargetAtTime(0, this.context.currentTime, 0.001);
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
    if (this.context && this.master)
      this.master.gain.setTargetAtTime(
        muted || document.hidden ? 0 : 0.65,
        this.context.currentTime,
        0.025,
      );
  }

  async suspend() {
    this.stop();
    if (this.context?.state === "running") await this.context.suspend();
  }

  async destroy() {
    this.destroyed = true;
    this.stop();
    if (this.context) await this.context.close();
    this.context = null;
  }
}
