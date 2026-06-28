# 打字機 · Typewriter

A typewriter simulator that writes on a **standard A4 sheet (210 × 297 mm)**.
Type 由左至右 within a line and 由上而下 down the page; press **Enter** — or, just
for fun, **wave at your webcam** — for a carriage return. Built with Next.js +
Web Audio (no sound assets) + MediaPipe hand tracking.

打字機模擬器,在標準 A4 紙上由左至右、由上而下打字;按 **Enter** 換行,或對著鏡頭
**揮手**換行(純趣味,效果和 Enter 完全一樣)。

## Features 功能

- **支援中文 (CJK input)** — a hidden input captures IME composition
  (注音/拼音); the in-progress reading shows as a dim underlined preview at the
  caret and commits as full-width glyphs. Mixed CJK/Latin lines measure
  correctly because the browser lays out each line.
- **標準 A4 紙** — a warm sheet centred on a wooden desk; lines fill top→down,
  the right-margin bell rings and blocks at `OVERFLOW_WIDTH_FRACTION` until you
  return.
- **可改字體** — pick 打字機 / 宋體 / 黑體 / 楷體 plus font size & line height
  live in the tuning panel (top-right), no reload.
- **塗銷 (strike-over)** — Backspace doesn't delete; like a real typewriter it
  crosses the last glyph out in red and keeps its column.
- **Carriage return, two ways** — press **Enter**, or enable the webcam and
  **wave**. The camera is entirely optional; Enter does the same thing.
- **匯出 · Export** — download the typed page as **.txt** / **.md**, or copy it
  to the clipboard (bottom-right). Struck-over glyphs are omitted so the export
  reads cleanly.
- **Landing / intro screen** — a bilingual welcome that explains the camera is
  optional and that **no video is ever recorded or uploaded**. The typewriter
  (and any camera/audio init) only mounts once you click **開始書寫 / Start**.
- Typewriter clack / bell / blocked-key audio via the Web Audio API — zero
  sound files shipped.

## Privacy 隱私

The webcam (if you turn it on) is used **only** for live hand-wave detection,
processed **on your device** via MediaPipe. There is **no recording, no
storage, and no upload** of any video or frame — the app has no upload feature
at all.

鏡頭(若你選擇開啟)僅用於本機即時的揮手偵測,**不會錄影、不會儲存、也不會上傳**任何
影片或畫面;App 本身沒有任何上傳功能。

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Click **開始書寫 / Start** on
the landing screen, then just start typing — no click needed.

## Project structure

```
app/
  layout.tsx     # metadata (bilingual SEO + OG/Twitter preview), fonts, <html>
  page.tsx       # landing → typewriter gate (dynamic, ssr:false)
  globals.css    # the A4 paper / wooden desk styling
  icon.svg       # favicon (crisp SVG); favicon.ico + apple-icon.png alongside
components/
  landing.tsx    # bilingual intro screen
  typewriter.tsx # main client shell — wires the engine + input sink + chrome
  export-button.tsx, help-button.tsx, tuning-panel.tsx, camera-banner.tsx, ...
lib/             # framework-agnostic core (imperative, off the React path)
  engine.ts      # state machine (NEUTRAL → TYPING → OVERFLOW → RETURNING)
  carriage.ts    # the paper/line DOM model + text serialization for Export
  gestures.ts    # MediaPipe wave detector
  audio.ts       # Web Audio clack/bell/block
  config.ts      # every feel-affecting knob (drives the tuning panel)
docs/            # architecture.md, typewriter-poc-spec.md, wave-tuning.md
legacy/          # the original browser-verified single-file build (index.html)
```

## Deployment

The OpenGraph / Twitter preview image (`public/image.png`) needs an absolute
URL for crawlers. Set the site origin so it resolves correctly:

```bash
# .env (or your host's env vars)
NEXT_PUBLIC_SITE_URL=https://your-domain.example
```

It falls back to `http://localhost:3000` for local dev.

## Docs

- `docs/architecture.md` — how the imperative core stays off the React path.
- `docs/typewriter-poc-spec.md` — the build spec.
- `docs/wave-tuning.md` — wave-detection tuning notes.
