/* =====================================================================
   lib/audio.ts
   Web Audio synthesis — no asset files. Ported verbatim (params + graph)
   from legacy/index.html §5. init() must run inside a user gesture so the
   AudioContext is unlocked under the browser autoplay policy.
   ===================================================================== */

import type { Config } from "./config";

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

interface WebkitWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export class TypewriterAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  constructor(private readonly config: Config) {}

  /** Create/resume the single shared AudioContext. Call inside a gesture. */
  init(): void {
    if (!this.ctx) {
      const w = window as WebkitWindow;
      const AC = window.AudioContext ?? w.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.config.MASTER_VOLUME;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  get ready(): boolean {
    return this.ctx != null && this.master != null;
  }

  /** Keep master gain live so the volume slider takes effect immediately. */
  private sync(): void {
    if (this.master) this.master.gain.value = this.config.MASTER_VOLUME;
  }

  /** Keystroke clack: short bandpassed noise burst + faint triangle click. */
  playClack(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    this.sync();
    const t0 = ctx.currentTime;
    const dur = rand(0.018, 0.03);

    // --- noise burst through a bandpass ---
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = rand(1500, 2500);
    bp.Q.value = rand(0.7, 1.2);

    const g = ctx.createGain();
    const lvl = this.config.CLACK_GAIN * rand(0.85, 1.0);
    g.gain.setValueAtTime(lvl, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);

    src.connect(bp).connect(g).connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.01);

    // --- short tonal click layered on top ---
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = rand(1150, 1300);
    const og = ctx.createGain();
    og.gain.setValueAtTime(lvl * 0.5, t0);
    og.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.02);
    osc.connect(og).connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.03);
  }

  /** Carriage-return bell: sine fundamental + faint inharmonic partial (~2.7×). */
  playDing(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    this.sync();
    const t0 = ctx.currentTime;
    const decay = this.config.DING_DECAY;

    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.value = this.config.DING_FREQ;
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.exponentialRampToValueAtTime(0.9, t0 + 0.004); // fast attack
    g1.gain.exponentialRampToValueAtTime(0.0006, t0 + decay);
    o1.connect(g1).connect(master);
    o1.start(t0);
    o1.stop(t0 + decay + 0.05);

    // inharmonic metallic partial
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.value = this.config.DING_FREQ * 2.7;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t0);
    g2.gain.exponentialRampToValueAtTime(0.28, t0 + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0004, t0 + decay * 0.7);
    o2.connect(g2).connect(master);
    o2.start(t0);
    o2.stop(t0 + decay + 0.05);
  }

  /** Blocked-key dull thunk: low sine, fast decay. */
  playBlock(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    this.sync();
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(this.config.BLOCK_FREQ, t0);
    o.frequency.exponentialRampToValueAtTime(this.config.BLOCK_FREQ * 0.7, t0 + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.6, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + 0.14);
    o.connect(g).connect(master);
    o.start(t0);
    o.stop(t0 + 0.16);
  }
}
