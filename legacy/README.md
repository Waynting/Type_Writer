# Typewriter Simulator — POC

A web-based "tactile typewriter" proof-of-concept. The single question it exists to answer:

> Is **type → carriage shifts → overflow → wave hand → *ding* → carriage snaps back** actually fun?

You type, the "paper" streams left under a fixed red strike-point. When the line fills up, a bell lights and the edges tint warm-red — the carriage is jammed and further typing is blocked (dull *thunk* + shake). To continue, **wave your hand across the webcam** (or press **Enter** as a stand-in): a bell *ding* plays and the whole line sweeps back to the home position.

Everything lives in one file: [`index.html`](./index.html) (HTML + inline CSS + inline JS). MediaPipe Hands is loaded from a CDN.

---

## How to run

`getUserMedia` (the webcam) requires a **secure context**. That means you must serve over `http://localhost` — opening the file directly as `file://` will block the camera.

From this directory:

```bash
python3 -m http.server 8000
```

Then open **`http://localhost:8000`** in **Chrome** (Chrome has the best MediaPipe support).

- Click anywhere on the page once so it has keyboard focus, then just start typing.
- The first keystroke unlocks audio (browser autoplay policy).

### Camera permission

On first load Chrome will ask to use your camera. **Allow it** to enable wave-to-return.
The status dot (bottom-left) shows: **loading** (amber, pulsing) → **ready** (green) → or **denied** (red).

If you deny the camera, or you're offline (MediaPipe can't load from the CDN), the app does **not** break: a banner appears — *"Camera unavailable — press Enter for carriage return"* — and **Enter** does the carriage return instead. Typing, audio, and overflow all work with no camera at all.

> Tip: to develop without a webcam at all, set `USE_WEBCAM: false` in the `CONFIG` block — the app then uses Enter exclusively and skips all MediaPipe code.

### Trying the wave

The wave gesture **only** triggers in the OVERFLOW state (this is the deliberate false-trigger guard — waving while typing does nothing). So: type until the bell lights, then sweep your hand left↔right across the camera. The debug HUD (top-left) shows `wave dx` live so you can see how big a sweep you're producing versus the threshold it needs.

---

## Tunable CONFIG constants

Every feel-affecting parameter is in the `CONFIG` object at the top of the `<script>` in `index.html`. Edit and reload — no build step.

### Layout / carriage
| Constant | Default | What it tunes |
|---|---|---|
| `FONT_FAMILY` | `'Courier New', ui-monospace, monospace` | Typeface of the writing surface (must be monospace). |
| `FONT_SIZE_PX` | `32` | Glyph size. |
| `LINE_HEIGHT_PX` | `44` | Height of the active line / caret / history rows. |
| `CHAR_WIDTH_OVERRIDE` | `null` | Force px-per-glyph. `null` = measure 50 "M"s at init (recommended). |
| `GUIDE_X_FRACTION` | `0.60` | Horizontal position of the fixed strike-point, as a fraction of window width. |
| `OVERFLOW_WIDTH_FRACTION` | `0.80` | Line width (fraction of window) at which OVERFLOW triggers. |
| `PREWARN_COLS` | `5` | Reserved: columns-before-overflow for a future pre-warning cue. |

### Animation / timing
| Constant | Default | What it tunes |
|---|---|---|
| `TYPE_SHIFT_MS` | `0` | Per-keystroke carriage shift duration. `0` = instant (snappy). |
| `RETURN_ANIM_MS` | `450` | Duration of the carriage snap-back sweep. |
| `RETURN_EASING` | `cubic-bezier(0.22,1,0.36,1)` | Easing curve of the snap-back (the "feel" of the return). |
| `RETURN_START_DELAY_MS` | `80` | Pause after the *ding* before the sweep starts. |
| `SHAKE_MS` | `120` | Duration of the blocked-key carriage shake. |

### Wave detection
| Constant | Default | What it tunes |
|---|---|---|
| `WAVE_WINDOW_MS` | `400` | Sliding time window over which hand travel is measured. |
| `WAVE_X_FRACTION` | `0.30` | Minimum horizontal hand travel (fraction of frame width) to count as a wave. Lower = easier to trigger. |
| `WAVE_COOLDOWN_MS` | `1500` | Lockout after a successful wave so one sweep ≠ multiple returns. |
| `WAVE_MIN_SAMPLES` | `3` | Minimum samples in the window before judging a wave. |
| `WAVE_DIRECTION` | `'any'` | `'any'` (magnitude only), `'ltr'`, or `'rtl'`. `'any'` avoids mirror-direction confusion. |
| `PALM_LANDMARKS` | `[0,5,9,13,17]` | Landmarks averaged for a stable palm-center x. |
| `MIRROR_X` | `true` | Mirror landmark x so movement matches the selfie-view preview. |

### MediaPipe / camera
| Constant | Default | What it tunes |
|---|---|---|
| `MODEL_COMPLEXITY` | `0` | Hand model complexity. `0` = fastest / lowest latency. |
| `MIN_DET_CONF` | `0.5` | Minimum detection confidence. |
| `MIN_TRK_CONF` | `0.5` | Minimum tracking confidence. |
| `CAM_WIDTH` / `CAM_HEIGHT` | `640` / `480` | Capture resolution (lower = less latency). |

### Audio (Web Audio — synthesized, no asset files)
| Constant | Default | What it tunes |
|---|---|---|
| `MASTER_VOLUME` | `0.5` | Overall output level. |
| `DING_FREQ` | `1180` | Carriage-return bell fundamental (Hz). |
| `DING_DECAY` | `0.6` | Bell decay time (s). |
| `CLACK_GAIN` | `0.5` | Keystroke clack loudness. |
| `BLOCK_FREQ` | `120` | Blocked-key dull-thunk pitch (Hz). |

### Flags / dev
| Constant | Default | What it tunes |
|---|---|---|
| `USE_WEBCAM` | `true` | `false` = skip MediaPipe entirely; Enter-only carriage return. |
| `ENTER_RETURN_ENABLED` | `true` | Allow Enter to trigger the return even with the webcam on (also force-enabled if the camera fails). |
| `SHOW_CAMERA_PREVIEW` | `true` | Show the mirrored corner webcam preview. |
| `DEBUG_HUD` | `true` | Show the live state / caretCol / wave-displacement readout (top-left). |

---

## Controls recap

- **Type** any printable key → carriage shifts left, clack sound.
- **Wave** across the camera while in OVERFLOW → carriage return.
- **Enter** → carriage return stand-in (works any time, gated by `ENTER_RETURN_ENABLED`).
- **Backspace** → ignored (a typewriter can't un-strike).
- Typing past a full line is **blocked** (thunk + shake) until you return the carriage.

---

## Notes / limitations (POC scope)

- No save/load/export, no settings page, no multiple themes — out of scope per the spec.
- Built and tested for Chrome on desktop. MediaPipe Hands needs a webcam and reasonable lighting.
- This is a feel-tuning rig: the HUD and the single `CONFIG` block exist so you can iterate fast on whether the wave gesture is *cool* or *annoying*.
