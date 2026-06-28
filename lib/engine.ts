/* =====================================================================
   lib/engine.ts
   The state-machine controller: ties paper + audio + state together.
   FRAMEWORK-AGNOSTIC — operates imperatively on DOM refs, never through
   React state/render.

   Static A4 model: text is committed through commitText() (so a single
   handler covers both Latin keystrokes and multi-char CJK IME commits),
   and a carriage return drops to a fresh line 由上而下.

   State machine (spec §4):
     NEUTRAL --type--> TYPING --type--> OVERFLOW --return--> RETURNING --> NEUTRAL
   ===================================================================== */

import { Carriage, type CarriageElements } from "./carriage";
import { TypewriterAudio } from "./audio";
import type { Config, State } from "./config";

export interface EngineElements extends CarriageElements {
  /** Full-screen overlay tinted in OVERFLOW + flashed on a blocked key. */
  edgeTint: HTMLElement;
}

export interface EngineHooks {
  /** Notified on every state transition (low-frequency; for UI mirroring). */
  onState?: (state: State) => void;
}

export interface EngineSnapshot {
  state: State;
  caretCol: number;
  lineWidthPx: number;
  overflowThresholdPx: number;
  charWidth: number;
  /** Repurposed for the HUD: the A4 content column width in px. */
  guideX: number;
}

export class TypewriterEngine {
  state: State = "NEUTRAL";
  readonly carriage: Carriage;
  readonly audio: TypewriterAudio;

  private detector: { clearBuffer: () => void } | null = null;

  constructor(
    private readonly els: EngineElements,
    private readonly config: Config,
    private readonly hooks: EngineHooks = {},
  ) {
    this.carriage = new Carriage(els, config);
    this.audio = new TypewriterAudio(config);
  }

  /** Wire the wave detector so OVERFLOW can clear its sample buffer. */
  setDetector(detector: { clearBuffer: () => void } | null): void {
    this.detector = detector;
  }

  /** Apply typography, build the first line, settle into NEUTRAL. */
  init(): void {
    this.carriage.applyTypography();
    this.carriage.init();
    this.setState("NEUTRAL");
  }

  /** Unlock the AudioContext — call from the first user gesture. */
  unlockAudio(): void {
    this.audio.init();
  }

  /** True while the right-margin bell is ringing and typing is blocked. */
  isOverflow(): boolean {
    return this.state === "OVERFLOW";
  }

  /**
   * Gate for the wave detector. In OVERFLOW a wave always returns (the
   * right-margin bell keeps blocking typing). With WAVE_REQUIRES_OVERFLOW off,
   * a wave returns the carriage in any non-RETURNING state — letting the writer
   * break a line on purpose, not only when the line fills. Cooldown + the
   * travel threshold (lib/gestures.ts) are the misfire guard.
   */
  canReturnNow(): boolean {
    if (this.state === "RETURNING") return false;
    if (this.config.WAVE_REQUIRES_OVERFLOW) return this.state === "OVERFLOW";
    return true;
  }

  private setState(next: State): void {
    this.state = next;
    this.els.app.dataset.state = next; // CSS drives bell + edge tint
    if (next === "OVERFLOW") this.detector?.clearBuffer();
    this.hooks.onState?.(next);
  }

  /* ---- text input hot path (Latin keystrokes + CJK IME commits) ---- */

  /**
   * Commit one or more already-resolved characters onto the active line.
   * Latin typing arrives one char at a time; a CJK composition commits a
   * whole string at once — both flow through here so audio + overflow stay
   * consistent. Blocked at the right margin until a carriage return.
   */
  commitText(str: string): void {
    if (this.state === "RETURNING") return;
    // Use the spread so surrogate-pair emoji / CJK count as one unit each.
    for (const ch of str) {
      if (ch === "\n") {
        this.doCarriageReturn();
        return;
      }
      if (this.state === "OVERFLOW") {
        this.audio.playBlock();
        this.shake();
        return;
      }
      this.carriage.appendChar(ch);
      this.audio.playClack();
      this.setState("TYPING");
      this.checkOverflow();
    }
  }

  /**
   * 塗銷 (Backspace): cross out the last typed character instead of deleting
   * it — a typewriter can't un-print ink, you can only strike over a mistake.
   * Plays a clack when a glyph is struck; no-op (silent) on an empty line.
   */
  strikeLastChar(): void {
    if (this.state === "RETURNING") return;
    if (this.carriage.strikeLast()) {
      this.audio.playClack();
    }
  }

  /** Live IME composition preview (注音/拼音 in progress). */
  setPending(str: string): void {
    this.carriage.setPending(str);
  }

  clearPending(): void {
    this.carriage.clearPending();
  }

  /** Viewport rect of the caret — used to park the hidden IME input. */
  caretRect(): DOMRect {
    return this.carriage.caretRect();
  }

  /** Enter path — honours the ENTER_RETURN_ENABLED flag. */
  requestEnterReturn(): void {
    if (this.state === "RETURNING") return;
    if (!this.config.ENTER_RETURN_ENABLED) return;
    this.doCarriageReturn();
  }

  private checkOverflow(): void {
    if (this.state === "OVERFLOW" || this.state === "RETURNING") return;
    if (this.carriage.isOverflowing()) this.setState("OVERFLOW");
  }

  /** Blocked-key feedback: shake the active line + flash the edge. */
  private shake(): void {
    const line = this.carriage.activeLineEl;
    const { edgeTint } = this.els;
    line.classList.remove("tw-shake");
    void line.offsetWidth; // force reflow so the animation restarts
    line.classList.add("tw-shake");
    window.setTimeout(
      () => line.classList.remove("tw-shake"),
      this.config.SHAKE_MS + 20,
    );
    edgeTint.classList.add("tw-flash");
    window.setTimeout(() => edgeTint.classList.remove("tw-flash"), 90);
  }

  /* ---- carriage return: wave OR Enter -> ding -> drop a line (由上而下) ----
     Synchronous in the static model: the next line is created immediately so
     typing never falls into a "returning" gap (there is no horizontal sweep to
     wait for), and the bell/tint clear at once by leaving OVERFLOW. */
  doCarriageReturn(): void {
    this.audio.playDing();
    this.carriage.newLine();
    this.setState("NEUTRAL");
  }

  /* ---- layout updates ---- */

  /** Re-apply typography (font / size / line-height changed), then relayout. */
  applyTypography(): void {
    this.carriage.applyTypography();
    this.carriage.measureCharWidth();
    this.carriage.computeLayout();
    this.reevaluateOverflow();
  }

  /** Remeasure + relayout (window resize). */
  handleResize(): void {
    this.carriage.measureCharWidth();
    this.carriage.computeLayout();
    this.reevaluateOverflow();
  }

  /** Relayout after a live config tweak (right margin) + re-check overflow. */
  recomputeLayout(): void {
    this.carriage.computeLayout();
    this.reevaluateOverflow();
  }

  /** Keep the OVERFLOW state consistent after the threshold/width moves. */
  private reevaluateOverflow(): void {
    if (this.state === "RETURNING") return;
    if (this.carriage.isOverflowing()) {
      if (this.state !== "OVERFLOW") this.setState("OVERFLOW");
    } else if (this.state === "OVERFLOW") {
      this.setState(this.carriage.caretCol > 0 ? "TYPING" : "NEUTRAL");
    }
  }

  /** Plain-text serialization of the whole document (for Export 匯出). */
  serializeText(): string {
    return this.carriage.serializeText();
  }

  getSnapshot(): EngineSnapshot {
    return {
      state: this.state,
      caretCol: this.carriage.caretCol,
      lineWidthPx: Math.round(this.carriage.lineWidthPx()),
      overflowThresholdPx: Math.round(this.carriage.overflowThreshold),
      charWidth: this.carriage.charWidth,
      guideX: Math.round(this.carriage.contentWidth()),
    };
  }

  dispose(): void {
    /* no timers to clear in the static model */
  }
}
