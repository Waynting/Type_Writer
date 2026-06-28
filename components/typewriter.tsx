"use client";

/* =====================================================================
   components/typewriter.tsx
   The main client shell. Renders the static A4 sheet, wires the
   framework-agnostic engine + wave detector, and captures keyboard +
   中文 IME input through a hidden textarea "sink".

   Architecture (spec §3): the per-keystroke path and the rAF wave loop run
   in lib/* against DOM refs — never through React state. React only manages
   chrome (tuning panel, camera banner, debug HUD) + a throttled HUD snapshot.

   中文支援: a focused hidden <textarea> receives composition events; the
   in-progress 注音/拼音 shows as a dim preview at the caret, and the committed
   string (1+ glyphs) is fed to the engine on compositionend. Latin keystrokes
   commit one char per input event. Both flow through engine.commitText().
   ===================================================================== */

import { useCallback, useEffect, useRef, useState } from "react";

import { type Config, defaultConfig } from "@/lib/config";
import { TypewriterEngine } from "@/lib/engine";
import { WaveDetector, type CamStatus } from "@/lib/gestures";
import { TuningPanel } from "@/components/tuning-panel";
import { CameraBanner } from "@/components/camera-banner";
import { DebugHud, type HudData } from "@/components/debug-hud";
import { HelpButton } from "@/components/help-button";
import { ExportButton } from "@/components/export-button";

const DOT_CLASS: Record<CamStatus, string> = {
  off: "bg-stone-400",
  loading: "bg-amber-500 shadow-[0_0_8px_rgba(216,161,58,0.85)] animate-pulse",
  ready: "bg-emerald-500 shadow-[0_0_8px_rgba(74,165,100,0.85)]",
  denied: "bg-red-600 shadow-[0_0_8px_rgba(192,57,43,0.85)]",
};

export default function Typewriter() {
  // ---- DOM refs (imperatively driven by the engine / detector) ----
  const appRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const edgeTintRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const sinkRef = useRef<HTMLTextAreaElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // ---- the single mutable config, shared by reference into lib/* ----
  const [config] = useState<Config>(() => ({ ...defaultConfig }));

  const engineRef = useRef<TypewriterEngine | null>(null);
  const detectorRef = useRef<WaveDetector | null>(null);

  // ---- low-frequency React chrome state ----
  const [camStatus, setCamStatus] = useState<CamStatus>("off");
  const [camLabel, setCamLabel] = useState("camera off");
  const [hudData, setHudData] = useState<HudData | null>(null);
  const [, setTick] = useState(0);

  const focusSink = useCallback(() => {
    sinkRef.current?.focus({ preventScroll: true });
  }, []);

  const startDetector = useCallback(() => {
    if (!config.USE_WEBCAM || detectorRef.current) return;
    const video = videoRef.current;
    const engine = engineRef.current;
    if (!video || !engine) return;

    const detector = new WaveDetector(config, video, {
      onWave: () => engineRef.current?.doCarriageReturn(),
      onStatus: (status, label) => {
        setCamStatus(status);
        setCamLabel(label);
      },
      shouldAccept: () => engineRef.current?.canReturnNow() ?? false,
    });
    detectorRef.current = detector;
    engine.setDetector(detector);
    void detector.start(); // async; handles its own errors / graceful degrade
  }, [config]);

  const stopDetector = useCallback(() => {
    detectorRef.current?.stop();
    detectorRef.current = null;
    engineRef.current?.setDetector(null);
    setCamStatus("off");
    setCamLabel("camera off");
  }, []);

  /** Apply side effects when a tuning knob changes (typography / webcam / chrome). */
  const handleConfigChange = useCallback(
    (key: keyof Config) => {
      if (
        key === "FONT_FAMILY" ||
        key === "FONT_SIZE_PX" ||
        key === "LINE_HEIGHT_PX"
      ) {
        engineRef.current?.applyTypography();
      }
      if (key === "OVERFLOW_WIDTH_FRACTION") {
        engineRef.current?.recomputeLayout();
      }
      if (key === "USE_WEBCAM") {
        if (config.USE_WEBCAM) startDetector();
        else stopDetector();
      }
      // Re-render chrome whose visibility is read live from the config.
      if (
        key === "USE_WEBCAM" ||
        key === "SHOW_CAMERA_PREVIEW" ||
        key === "DEBUG_HUD"
      ) {
        setTick((t) => t + 1);
      }
      // Keep typing alive after touching a control.
      focusSink();
    },
    [config, startDetector, stopDetector, focusSink],
  );

  // ---- one-time setup: engine, input listeners, detector, HUD poll ----
  useEffect(() => {
    const app = appRef.current;
    const page = pageRef.current;
    const content = contentRef.current;
    const measure = measureRef.current;
    const edgeTint = edgeTintRef.current;
    const sink = sinkRef.current;
    if (!app || !page || !content || !measure || !edgeTint || !sink) return;

    const engine = new TypewriterEngine(
      { app, page, content, measure, edgeTint },
      config,
    );
    engineRef.current = engine;
    engine.init();
    sink.focus({ preventScroll: true });

    // --- input capture (Latin + 中文 IME) on the hidden sink ---
    // `composing` gates input events while an IME composition is in flight.
    // On commit we read the text then clear the sink, so the browser's trailing
    // input event sees an empty value and no-ops — no double commit, and no
    // risk of swallowing a later real keystroke.
    let composing = false;

    /** Park the hidden input at the caret so the IME candidate popup shows there. */
    const syncSinkPos = () => {
      const r = engine.caretRect();
      sink.style.left = `${r.left}px`;
      sink.style.top = `${r.top}px`;
    };

    const onCompositionStart = () => {
      composing = true;
    };
    const onCompositionUpdate = () => {
      engine.setPending(sink.value);
      syncSinkPos();
    };
    const onCompositionEnd = (e: CompositionEvent) => {
      composing = false;
      const text = e.data || sink.value;
      engine.clearPending();
      sink.value = "";
      if (text) engine.commitText(text);
      syncSinkPos();
    };
    const onInput = (e: Event) => {
      const native = e as InputEvent;
      if (composing || native.isComposing) {
        engine.setPending(sink.value);
        return;
      }
      const text = sink.value;
      sink.value = "";
      if (text) engine.commitText(text);
      syncSinkPos();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      engine.unlockAudio(); // first gesture unlocks the AudioContext
      if (e.isComposing || composing) return; // let the IME consume keys
      if (e.key === "Enter") {
        e.preventDefault();
        engine.requestEnterReturn();
        syncSinkPos();
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault(); // typewriters don't delete — they 塗銷 (strike over)
        engine.strikeLastChar();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault(); // 段首縮排：兩個全形空格 (vibe-text logic)
        engine.commitText("　　");
        syncSinkPos();
        return;
      }
    };

    // Keep the sink focused so you can type without clicking, but don't fight
    // the tuning panel: only reclaim focus when it fell to nowhere/body/app.
    const onBlur = () => {
      window.setTimeout(() => {
        const a = document.activeElement as HTMLElement | null;
        if (!a || a === document.body || a === app) {
          sink.focus({ preventScroll: true });
        }
      }, 0);
    };

    sink.addEventListener("compositionstart", onCompositionStart);
    sink.addEventListener("compositionupdate", onCompositionUpdate);
    sink.addEventListener("compositionend", onCompositionEnd);
    sink.addEventListener("input", onInput);
    sink.addEventListener("keydown", onKeyDown);
    sink.addEventListener("blur", onBlur);

    const onResize = () => engine.handleResize();
    window.addEventListener("resize", onResize);

    // Fonts can change measured glyph width once loaded — remeasure.
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => engineRef.current?.handleResize());
    }

    // Throttled HUD snapshot (10fps) — off the hot path entirely.
    const hudTimer = window.setInterval(() => {
      if (!config.DEBUG_HUD || !engineRef.current) return;
      const snap = engineRef.current.getSnapshot();
      const dbg = detectorRef.current?.getDebug() ?? {
        displacement: 0,
        samples: 0,
      };
      setHudData({
        ...snap,
        waveDisplacement: dbg.displacement,
        waveSamples: dbg.samples,
        waveThreshold: config.WAVE_X_FRACTION,
      });
    }, 100);

    // Kick off the webcam (non-blocking — typing already works).
    if (config.USE_WEBCAM) startDetector();

    return () => {
      sink.removeEventListener("compositionstart", onCompositionStart);
      sink.removeEventListener("compositionupdate", onCompositionUpdate);
      sink.removeEventListener("compositionend", onCompositionEnd);
      sink.removeEventListener("input", onInput);
      sink.removeEventListener("keydown", onKeyDown);
      sink.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onResize);
      window.clearInterval(hudTimer);
      detectorRef.current?.stop();
      detectorRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [config, startDetector]);

  const previewVisible =
    config.USE_WEBCAM &&
    config.SHOW_CAMERA_PREVIEW &&
    (camStatus === "ready" || camStatus === "loading");

  return (
    <div
      ref={appRef}
      className="tw-app"
      data-state="NEUTRAL"
      onMouseDown={(e) => {
        // Click the desk/paper to (re)focus typing, but let panel controls work.
        const t = e.target as HTMLElement;
        if (!t.closest('[data-slot="sheet-content"]') && t.tagName !== "TEXTAREA") {
          focusSink();
        }
      }}
    >
      {/* desk → centered A4 sheet → writing column (lines stack 由上而下) */}
      <div className="tw-desk">
        <div ref={pageRef} className="tw-page">
          <div ref={contentRef} className="tw-content" />
        </div>
      </div>

      {/* overflow cues (CSS-driven via .tw-app[data-state="OVERFLOW"]) */}
      <div className="tw-bell" aria-hidden>
        {"\u{1F514}"}
      </div>
      <div className="tw-hint" aria-hidden>
        {"‹"} 揮手 / Enter 換行 {"›"}
      </div>
      <div ref={edgeTintRef} className="tw-edge" />

      {/* hidden char-width measurer */}
      <span ref={measureRef} className="tw-measure" aria-hidden />

      {/* hidden input sink — captures keystrokes + 中文 IME composition */}
      <textarea
        ref={sinkRef}
        className="tw-sink"
        aria-label="typewriter input"
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        rows={1}
      />

      {/* mirrored corner camera preview (always mounted for the detector) */}
      <video
        ref={videoRef}
        className="tw-preview"
        style={{ opacity: previewVisible ? 0.92 : 0 }}
        autoPlay
        playsInline
        muted
      />

      {/* camera status dot */}
      <div className="tw-camstatus">
        <span className={`tw-dot ${DOT_CLASS[camStatus]}`} />
        <span>{camLabel}</span>
      </div>

      {/* shadcn chrome */}
      <TuningPanel config={config} onChange={handleConfigChange} />
      <CameraBanner status={camStatus} />
      {config.DEBUG_HUD && hudData ? <DebugHud data={hudData} /> : null}

      {/* bottom-right: 匯出 + help (?) → 使用說明 */}
      <ExportButton getText={() => engineRef.current?.serializeText() ?? ""} />
      <HelpButton />
    </div>
  );
}
