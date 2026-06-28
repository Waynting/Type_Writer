/* =====================================================================
   lib/gestures.ts
   Hand-wave detector built on @mediapipe/tasks-vision HandLandmarker.

   Architecture rules (spec §3 rule 4):
     - MediaPipe is dynamic-imported INSIDE start() so it never lands in the
       server bundle. The named imports below are TYPE-ONLY (erased at build).
     - We own getUserMedia + a requestAnimationFrame loop calling
       detectForVideo — full control over detection cadence + latency.

   Wave algorithm (spec §4, ported from legacy onResults):
     palm-center-average x -> mirror -> sliding time window -> displacement
     (max-min) > WAVE_X_FRACTION -> cooldown -> OVERFLOW gate -> fire.
   ===================================================================== */

import type {
  HandLandmarker,
  HandLandmarkerResult,
  NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import type { Config } from "./config";

export type CamStatus = "off" | "loading" | "ready" | "denied";

export interface WaveDetectorHooks {
  /** Fired once per valid wave (already gated + cooled down). */
  onWave: () => void;
  /** Camera lifecycle for the banner / status dot. */
  onStatus: (status: CamStatus, label: string) => void;
  /** Gate: only accept a wave when this returns true (OVERFLOW only). */
  shouldAccept: () => boolean;
}

const WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

interface Sample {
  t: number;
  x: number;
}

export class WaveDetector {
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private rafId = 0;
  private running = false;
  private lastVideoTime = -1;

  // ---- wave state ----
  private buffer: Sample[] = [];
  private lastWaveTime = 0;
  private lastDisplacement = 0;
  private readySignalled = false;

  constructor(
    private readonly config: Config,
    private readonly video: HTMLVideoElement,
    private readonly hooks: WaveDetectorHooks,
  ) {}

  /** HUD readout. */
  getDebug(): { displacement: number; samples: number } {
    return { displacement: this.lastDisplacement, samples: this.buffer.length };
  }

  /** Clear samples — called by the engine on entering OVERFLOW (false-trigger guard). */
  clearBuffer(): void {
    this.buffer = [];
  }

  /**
   * Boot MediaPipe + camera. Never throws past here; degrades gracefully so
   * typing + Enter keep working (spec §6 graceful degradation).
   */
  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.hooks.onStatus("loading", "camera loading…");

    try {
      // Dynamic import — keeps MediaPipe out of the SSR/server bundle.
      const { FilesetResolver, HandLandmarker } = await import(
        "@mediapipe/tasks-vision"
      );

      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      this.landmarker = await this.createLandmarker(HandLandmarker, vision);

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: this.config.CAM_WIDTH, height: this.config.CAM_HEIGHT },
      });
      // A stop() may have raced in while we were awaiting.
      if (!this.running) {
        this.teardownMedia();
        return;
      }
      this.video.srcObject = this.stream;
      await this.video.play();

      this.loop();
    } catch (err) {
      this.fail(err);
    }
  }

  /** Try GPU first, fall back to CPU if the GPU delegate is unavailable. */
  private async createLandmarker(
    HandLandmarker: typeof import("@mediapipe/tasks-vision").HandLandmarker,
    vision: Awaited<
      ReturnType<
        typeof import("@mediapipe/tasks-vision").FilesetResolver.forVisionTasks
      >
    >,
  ): Promise<HandLandmarker> {
    const base = {
      baseOptions: { modelAssetPath: MODEL_URL },
      numHands: 1,
      runningMode: "VIDEO" as const,
      minHandDetectionConfidence: this.config.MIN_DET_CONF,
      minTrackingConfidence: this.config.MIN_TRK_CONF,
    };
    try {
      return await HandLandmarker.createFromOptions(vision, {
        ...base,
        baseOptions: { ...base.baseOptions, delegate: "GPU" },
      });
    } catch {
      return await HandLandmarker.createFromOptions(vision, {
        ...base,
        baseOptions: { ...base.baseOptions, delegate: "CPU" },
      });
    }
  }

  /** Stop everything and release the camera. */
  stop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.lastVideoTime = -1;
    this.buffer = [];
    this.readySignalled = false;
    this.teardownMedia();
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        /* ignore */
      }
      this.landmarker = null;
    }
    this.hooks.onStatus("off", "camera off");
  }

  private teardownMedia(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    this.video.srcObject = null;
  }

  /** rAF detection loop — only runs detectForVideo on fresh frames. */
  private loop = (): void => {
    if (!this.running || !this.landmarker) return;
    const video = this.video;

    if (video.readyState >= 2 && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      try {
        const result = this.landmarker.detectForVideo(video, performance.now());
        this.onResults(result);
      } catch {
        /* per-frame guard — never let one bad frame kill the loop */
      }
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  /** Palm center x = average of PALM_LANDMARKS, mirror-adjusted. */
  private palmCenterX(lm: NormalizedLandmark[]): number {
    let sum = 0;
    for (const idx of this.config.PALM_LANDMARKS) sum += lm[idx].x;
    const raw = sum / this.config.PALM_LANDMARKS.length;
    return this.config.MIRROR_X ? 1 - raw : raw;
  }

  private onResults(result: HandLandmarkerResult): void {
    if (!this.readySignalled) {
      this.readySignalled = true;
      this.hooks.onStatus("ready", "camera ready");
    }

    const hand = result.landmarks?.[0];
    if (!hand) return;

    const x = this.palmCenterX(hand);
    const now = performance.now();

    // Push sample, drop entries older than the window.
    this.buffer.push({ t: now, x });
    const cutoff = now - this.config.WAVE_WINDOW_MS;
    while (this.buffer.length && this.buffer[0].t < cutoff) this.buffer.shift();

    if (this.buffer.length < this.config.WAVE_MIN_SAMPLES) return;

    // Displacement is computed always (informational for HUD tuning).
    let xmin = Infinity;
    let xmax = -Infinity;
    let tmin = 0;
    let tmax = 0;
    for (const s of this.buffer) {
      if (s.x < xmin) {
        xmin = s.x;
        tmin = s.t;
      }
      if (s.x > xmax) {
        xmax = s.x;
        tmax = s.t;
      }
    }
    this.lastDisplacement = xmax - xmin;

    // ---- gating ----
    if (!this.hooks.shouldAccept()) return; // OVERFLOW-only false-trigger guard
    if (now - this.lastWaveTime < this.config.WAVE_COOLDOWN_MS) return; // cooldown
    if (this.lastDisplacement < this.config.WAVE_X_FRACTION) return; // not enough travel

    // Optional direction constraint (peak after trough => left-to-right).
    if (this.config.WAVE_DIRECTION !== "any") {
      const movingLtoR = tmax > tmin;
      const ok = this.config.WAVE_DIRECTION === "ltr" ? movingLtoR : !movingLtoR;
      if (!ok) return;
    }

    // Valid wave!
    this.lastWaveTime = now;
    this.buffer = [];
    this.hooks.onWave();
  }

  private fail(err: unknown): void {
    this.running = false;
    this.teardownMedia();
    const isDenied =
      err instanceof DOMException &&
      (err.name === "NotAllowedError" || err.name === "SecurityError");
    const reason = isDenied
      ? "Camera permission denied"
      : `Camera unavailable: ${err instanceof Error ? err.message : String(err)}`;
    console.warn("[typewriter]", reason);
    this.hooks.onStatus("denied", "camera unavailable");
  }
}
