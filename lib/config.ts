/* =====================================================================
   lib/config.ts
   The single source of truth for every feel-affecting knob.

   Values are lifted verbatim from the browser-verified single-file build
   (legacy/index.html §1 CONFIG). Keep them here — do NOT re-pick constants.

   `defaultConfig` seeds a *mutable* object that is shared by reference into
   the engine + wave detector, so moving a slider in the tuning panel takes
   effect immediately with no reload (spec §3, §5).
   ===================================================================== */

/** Finite state-machine states (spec §4). */
export type State = "NEUTRAL" | "TYPING" | "OVERFLOW" | "RETURNING";

/** Wave-trigger direction constraint (spec §4). */
export type WaveDirection = "any" | "ltr" | "rtl";

export interface Config {
  // ---- Layout / carriage ----
  FONT_FAMILY: string;
  FONT_SIZE_PX: number;
  LINE_HEIGHT_PX: number;
  /** px per glyph; null => measure at init from a 50×"M" span. */
  CHAR_WIDTH_OVERRIDE: number | null;
  /** Fixed strike-point x = fraction * innerWidth. */
  GUIDE_X_FRACTION: number;
  /** Line width (fraction of innerWidth) that triggers OVERFLOW. */
  OVERFLOW_WIDTH_FRACTION: number;
  /** (reserved) columns before overflow to hint. */
  PREWARN_COLS: number;

  // ---- Animation / timing ----
  TYPE_SHIFT_MS: number;
  RETURN_ANIM_MS: number;
  RETURN_EASING: string;
  RETURN_START_DELAY_MS: number;
  SHAKE_MS: number;

  // ---- Wave detection ----
  WAVE_WINDOW_MS: number;
  WAVE_X_FRACTION: number;
  WAVE_COOLDOWN_MS: number;
  WAVE_MIN_SAMPLES: number;
  WAVE_DIRECTION: WaveDirection;
  /** Landmarks averaged for a stable palm-center x (wrist + 4 finger MCPs). */
  PALM_LANDMARKS: number[];
  /** Mirror landmark x (selfie-view feels natural). */
  MIRROR_X: boolean;
  /** true (legacy): waves only fire in OVERFLOW. false: a wave returns the
      carriage any time — cooldown + travel threshold guard against misfire. */
  WAVE_REQUIRES_OVERFLOW: boolean;

  // ---- MediaPipe / camera ----
  /** Kept for fidelity; tasks-vision uses a fixed float16 model. */
  MODEL_COMPLEXITY: number;
  MIN_DET_CONF: number;
  MIN_TRK_CONF: number;
  CAM_WIDTH: number;
  CAM_HEIGHT: number;

  // ---- Audio ----
  MASTER_VOLUME: number;
  DING_FREQ: number;
  DING_DECAY: number;
  CLACK_GAIN: number;
  BLOCK_FREQ: number;

  // ---- Flags / dev ----
  USE_WEBCAM: boolean;
  ENTER_RETURN_ENABLED: boolean;
  SHOW_CAMERA_PREVIEW: boolean;
  DEBUG_HUD: boolean;
}

/**
 * Curated font stacks for the typography picker (中文可改字體).
 * Each value is a CSS font-family stack: a Latin face first, then CJK
 * fallbacks that ship on macOS / Windows (Songti, PingFang, Kaiti) so
 * Chinese renders intentionally without bundling a megabyte web font.
 */
export const FONT_OPTIONS: { value: string; label: string }[] = [
  {
    label: "打字機",
    value: "'Courier New', 'Songti SC', 'SimSun', ui-monospace, monospace",
  },
  {
    label: "宋體",
    value: "'Songti SC', 'SimSun', 'Noto Serif CJK SC', 'Times New Roman', serif",
  },
  {
    label: "黑體",
    value:
      "'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Helvetica Neue', sans-serif",
  },
  {
    label: "楷體",
    value: "'Kaiti SC', 'KaiTi', 'STKaiti', 'Noto Serif CJK SC', serif",
  },
  {
    label: "Times",
    value: "'Times New Roman', Times, 'Songti SC', 'SimSun', serif",
  },
];

/** Defaults — paper is now a static A4 sheet; Latin stays typewriter-y,
    CJK falls back to a system Chinese face (spec: 支援中文 / A4). */
export const defaultConfig: Config = {
  // ---- Layout / carriage ----
  FONT_FAMILY: FONT_OPTIONS[0].value,
  FONT_SIZE_PX: 22,
  LINE_HEIGHT_PX: 38,
  CHAR_WIDTH_OVERRIDE: null,
  GUIDE_X_FRACTION: 0.6,
  /** Fraction of the A4 content width at which the right-margin bell rings
      and the strike point is blocked until a carriage return. */
  OVERFLOW_WIDTH_FRACTION: 0.94,
  PREWARN_COLS: 5,

  // ---- Animation / timing ----
  TYPE_SHIFT_MS: 0,
  RETURN_ANIM_MS: 450,
  RETURN_EASING: "cubic-bezier(0.22,1,0.36,1)",
  RETURN_START_DELAY_MS: 80,
  SHAKE_MS: 120,

  // ---- Wave detection ----
  WAVE_WINDOW_MS: 400,
  WAVE_X_FRACTION: 0.3,
  WAVE_COOLDOWN_MS: 1500,
  WAVE_MIN_SAMPLES: 3,
  WAVE_DIRECTION: "any",
  PALM_LANDMARKS: [0, 5, 9, 13, 17],
  MIRROR_X: true,
  WAVE_REQUIRES_OVERFLOW: true,

  // ---- MediaPipe / camera ----
  MODEL_COMPLEXITY: 0,
  MIN_DET_CONF: 0.5,
  MIN_TRK_CONF: 0.5,
  CAM_WIDTH: 640,
  CAM_HEIGHT: 480,

  // ---- Audio ----
  MASTER_VOLUME: 0.5,
  DING_FREQ: 1180,
  DING_DECAY: 0.6,
  CLACK_GAIN: 0.5,
  BLOCK_FREQ: 120,

  // ---- Flags / dev ----
  USE_WEBCAM: true,
  ENTER_RETURN_ENABLED: true,
  SHOW_CAMERA_PREVIEW: true,
  DEBUG_HUD: true,
};

/* ---------------------------------------------------------------------
   Tunables descriptor — drives the generic shadcn tuning panel (spec §3).
   Each entry maps a Config key to a control kind + render metadata.
   --------------------------------------------------------------------- */

export type TunableKind = "slider" | "switch" | "select";

interface BaseTunable {
  key: keyof Config;
  label: string;
  kind: TunableKind;
  hint?: string;
}

export interface SliderTunable extends BaseTunable {
  kind: "slider";
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** Decimal places to show in the readout (default derived from step). */
  precision?: number;
}

export interface SwitchTunable extends BaseTunable {
  kind: "switch";
}

export interface SelectTunable extends BaseTunable {
  kind: "select";
  options: { value: string; label: string }[];
}

export type Tunable = SliderTunable | SwitchTunable | SelectTunable;

export interface TunableGroup {
  group: string;
  items: Tunable[];
}

export const tunables: TunableGroup[] = [
  {
    group: "Typography 字體",
    items: [
      {
        key: "FONT_FAMILY",
        label: "Font 字體",
        kind: "select",
        options: FONT_OPTIONS,
      },
      {
        key: "FONT_SIZE_PX",
        label: "Font size 字級",
        kind: "slider",
        min: 18,
        max: 48,
        step: 1,
        unit: "px",
      },
      {
        key: "LINE_HEIGHT_PX",
        label: "Line height 行距",
        kind: "slider",
        min: 28,
        max: 80,
        step: 1,
        unit: "px",
      },
    ],
  },
  {
    group: "Wave detection",
    items: [
      {
        key: "WAVE_X_FRACTION",
        label: "Wave travel",
        kind: "slider",
        min: 0.05,
        max: 0.6,
        step: 0.01,
        precision: 2,
        unit: "× frame",
        hint: "Min horizontal hand travel to count as a wave.",
      },
      {
        key: "WAVE_WINDOW_MS",
        label: "Wave window",
        kind: "slider",
        min: 150,
        max: 800,
        step: 10,
        unit: "ms",
      },
      {
        key: "WAVE_COOLDOWN_MS",
        label: "Wave cooldown",
        kind: "slider",
        min: 500,
        max: 3000,
        step: 50,
        unit: "ms",
        hint: "Lockout after a trigger — one wave, one return.",
      },
      {
        key: "WAVE_DIRECTION",
        label: "Wave direction",
        kind: "select",
        options: [
          { value: "any", label: "Any" },
          { value: "ltr", label: "L → R" },
          { value: "rtl", label: "R → L" },
        ],
      },
      {
        key: "WAVE_REQUIRES_OVERFLOW",
        label: "Wave only when full 滿了才收揮手",
        kind: "switch",
        hint: "Off = wave returns the carriage any time, not only at the right margin.",
      },
    ],
  },
  {
    group: "Carriage return",
    items: [
      {
        key: "RETURN_ANIM_MS",
        label: "Return sweep",
        kind: "slider",
        min: 150,
        max: 900,
        step: 10,
        unit: "ms",
      },
      {
        key: "RETURN_START_DELAY_MS",
        label: "Pre-sweep pause",
        kind: "slider",
        min: 0,
        max: 400,
        step: 10,
        unit: "ms",
        hint: "Pause after the ding before the carriage sweeps.",
      },
    ],
  },
  {
    group: "Paper 紙張",
    items: [
      {
        key: "OVERFLOW_WIDTH_FRACTION",
        label: "Right margin 右邊界",
        kind: "slider",
        min: 0.5,
        max: 0.99,
        step: 0.01,
        precision: 2,
        unit: "× page",
        hint: "How far across the A4 line the bell rings and typing blocks.",
      },
    ],
  },
  {
    group: "Audio",
    items: [
      {
        key: "MASTER_VOLUME",
        label: "Master volume",
        kind: "slider",
        min: 0,
        max: 1,
        step: 0.01,
        precision: 2,
      },
      {
        key: "DING_FREQ",
        label: "Bell pitch",
        kind: "slider",
        min: 600,
        max: 2000,
        step: 10,
        unit: "Hz",
      },
    ],
  },
  {
    group: "Flags",
    items: [
      { key: "USE_WEBCAM", label: "Use webcam", kind: "switch" },
      { key: "ENTER_RETURN_ENABLED", label: "Enter returns", kind: "switch" },
      { key: "SHOW_CAMERA_PREVIEW", label: "Camera preview", kind: "switch" },
      { key: "DEBUG_HUD", label: "Debug HUD", kind: "switch" },
    ],
  },
];

/** Narrow, no-`any` setter used by the generic tuning panel. */
export function setConfigValue(
  config: Config,
  key: keyof Config,
  value: number | boolean | string,
): void {
  (config as unknown as Record<string, unknown>)[key] = value;
}
