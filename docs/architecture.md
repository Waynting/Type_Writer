# Type_Wrter 系統架構

> 這份文件描述**目前 codebase 的實際架構**(不是 spec 的原始構想 —— 兩者有一處重要分歧,見最後一節)。
> 相關文件:`typewriter-poc-spec.md`(產品意圖與驗收標準)、`docs/wave-tuning.md`(揮手調校與換行時機設計)。

---

## 一句話總結

一個**框架無關的命令式打字機引擎**(`lib/`,每次按鍵直接操作 DOM,不經 React)外面包一層**只負責低頻 UI 的 React 殼**(`components/`)。所有手感參數集中在一份**可變的共享 config 物件**,滑桿一動引擎即時讀到,不用重載。

---

## 兩層分工(這是整個架構的核心決定)

```
┌─────────────────────────────────────────────────────────────┐
│  React 殼層 (components/)  — 只管低頻 UI                       │
│  typewriter.tsx  調參面板  相機橫幅  Debug HUD  說明按鈕         │
│        │ 建立 refs、掛事件、輪詢 HUD(10fps)                    │
│        ▼                                                       │
│  ┌───────────────────────────────────────────────────────┐   │
│  │  命令式引擎層 (lib/)  — 框架無關、直接操作 DOM ref        │   │
│  │  engine ── carriage(紙張) ── audio(Web Audio)          │   │
│  │     └──── gestures(WaveDetector / MediaPipe)            │   │
│  │  config.ts:單一可變設定來源,兩層共享同一個物件          │   │
│  └───────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

**為什麼這樣切:** 打字是高頻熱路徑。每個按鍵如果都走 React `setState` → render,會掉幀。所以**熱路徑完全不經 React** —— 引擎拿到 DOM ref 直接 append glyph、播音效、改 `data-state`。React 只處理低頻的東西:調參面板、HUD(節流到 10fps)、相機狀態橫幅。

**共享可變 config:** `config.ts` 的 `defaultConfig` 是一個 mutable 物件,**以 reference 同時給** React(調參面板)和引擎(`engine`/`carriage`/`audio`/`gestures` 建構子都收同一份)。調參面板呼叫 `setConfigValue(config, key, value)` 原地改它,引擎下一幀就讀到新值。沒有 prop drilling、沒有狀態同步、沒有重載(`tuning-panel.tsx:8-11`、`config.ts:8-10`)。

---

## 模組地圖(每個檔案負責什麼)

### 進入點 / 框架

| 檔案 | 職責 |
|------|------|
| `app/page.tsx` | `'use client'` + `next/dynamic({ ssr:false })` 載入 `<Typewriter>`,附 loading fallback。**SSR 杜絕的第一道防線。** |
| `app/layout.tsx` + `app/globals.css` | 根 layout + Tailwind/主題 token + 紙張/游標/鈴鐺/邊界提示的自訂 CSS(`.tw-*` class、`data-state` 驅動的視覺)。 |

### React 殼層 `components/`

| 檔案 | 職責 |
|------|------|
| `typewriter.tsx` | **主元件 / 唯一的協調者**。建立所有 DOM ref、`useEffect` 內建引擎、掛輸入事件(含中文 IME)、啟動 WaveDetector、輪詢 HUD、渲染整個畫面。 |
| `tuning-panel.tsx` | shadcn `Sheet`,**完全泛型地**從 `config.tunables` 渲染 slider/switch/select。改值 → `setConfigValue` 改 live config → `onChange(key)` 讓 host 跑副作用。 |
| `camera-banner.tsx` | shadcn `Alert`:相機載入中 / 權限被拒的非阻斷提示。 |
| `debug-hud.tsx` | shadcn `Card`:顯示 state / caretCol / 揮手 displacement 等即時數字(調手感用)。 |
| `help-button.tsx` | 右下角 `?` → 使用說明。 |
| `ui/` | shadcn 原語(button/slider/card/sheet/alert/switch/label…)。 |

### 命令式引擎層 `lib/`(純 TS,框架無關,可被 React / 未來 Tauri / 測試直接呼叫)

| 檔案 | 職責 |
|------|------|
| `config.ts` | **單一設定來源**。`Config` 介面 + `defaultConfig`(可變)+ `tunables`(驅動泛型面板的描述子)+ `setConfigValue`。 |
| `engine.ts` | **狀態機控制器**。把 carriage + audio + state 串起來;`commitText` 熱路徑、`doCarriageReturn`、超界偵測、揮手閘(`isOverflow` / `canReturnNow`)。 |
| `carriage.ts` | **紙張模型**(純 DOM 幾何)。append/塗銷字、換行、用瀏覽器量到的行寬判超界。 |
| `audio.ts` | **Web Audio 合成**,零素材檔。`playClack`(喀噠)/`playDing`(鈴)/`playBlock`(悶響)。 |
| `gestures.ts` | **WaveDetector**:`getUserMedia` + MediaPipe `HandLandmarker`,自跑 rAF 迴圈,滑動窗位移判揮手。 |
| `utils.ts` | shadcn `cn()` 類小工具。 |

依賴方向:`engine → {carriage, audio}`、`engine ←gate→ gestures`、所有人 `→ config`。**`lib/` 不 import `components/` 或 React**(可移植性的底線)。

---

## 狀態機(spec §4)

```
        打字            打字              揮手/Enter
[NEUTRAL] ──→ [TYPING] ──→ [OVERFLOW] ─────────────→ [RETURNING] ──→ [NEUTRAL]
   ↑          (append)    (擋字+鈴+邊界)   (叮+換行,static 下同步)     │
   └──────────────────────────────────────────────────────────────────┘
```

- **NEUTRAL**:游標在行首,等輸入。
- **TYPING**:每個按鍵 append 一個字 glyph + 播喀噠 + 檢查超界。
- **OVERFLOW**:行寬 ≥ `OVERFLOW_WIDTH_FRACTION × 內容寬`。鈴鐺亮、邊界變色;**繼續打字被擋下**(`playBlock` + 抖動)。
- **RETURNING**:在 static A4 模型下其實是瞬時的 —— `doCarriageReturn()` 同步播叮 + 換新行 + 回 NEUTRAL,沒有等待橫向歸位的空檔(`engine.ts:165-173`)。

狀態變化會寫進 `app.dataset.state`(`engine.ts:79`),CSS 用 `[data-state="OVERFLOW"]` 驅動鈴鐺/邊界視覺 —— **視覺由 CSS 管,引擎只翻屬性**。

---

## 資料流:一次按鍵

```
鍵盤 → 隱藏 <textarea.tw-sink>  (keydown / input / composition 事件)
     → typewriter.tsx 的 handler
        • 第一次 keydown: engine.unlockAudio()(autoplay policy)
        • Enter → engine.requestEnterReturn()
        • Backspace → engine.strikeLastChar()   (塗銷,不是刪除)
        • Tab → engine.commitText("　　")        (全形縮排)
        • 一般字 / IME commit → engine.commitText(text)
     → engine.commitText()              [熱路徑,不經 React]
        • carriage.appendChar()  → DOM 直接 append <span.tw-char>
        • audio.playClack()
        • setState("TYPING") → checkOverflow()
```

中文 IME 走 `compositionstart/update/end`:組字中用 `engine.setPending()` 顯示淡色預覽,commit 時才 `commitText` 整串(`typewriter.tsx:152-177`)。隱藏 sink 停在游標位置,讓注音/拼音候選窗出現在對的地方。

---

## 資料流:一次揮手

```
webcam → MediaPipe HandLandmarker (rAF 迴圈, numHands:1, GPU→CPU 退化)
     → WaveDetector.onResults()
        • palmCenterX = 平均 [0,5,9,13,17] 的 x,鏡像
        • 推進滑動時間窗 (WAVE_WINDOW_MS),算 displacement = max-min
        • 四道閘:
            1. shouldAccept()  → engine.canReturnNow()   ← 換行時機的關鍵閘
            2. cooldown (WAVE_COOLDOWN_MS)
            3. displacement ≥ WAVE_X_FRACTION
            4. direction (any/ltr/rtl)
        • 全過 → onWave() → engine.doCarriageReturn()
```

`canReturnNow()`(`engine.ts`)決定「什麼時候算數」:`WAVE_REQUIRES_OVERFLOW=true` 時只有 OVERFLOW 收揮手(舊行為);關掉後任何非 RETURNING 狀態都能揮手換行(主動斷行)。詳見 `docs/wave-tuning.md` Part 6。

MediaPipe 在 `start()` **內動態 import**(`gestures.ts:84`),wasm/模型從 CDN 拉(目前 `@latest` 未鎖版 —— 公開 demo 前要處理,見 wave-tuning 與 design doc)。

---

## SSR 安全(Next.js 兩條鐵則)

1. 任何碰 `window`/`document`/`navigator`/`AudioContext`/MediaPipe 的程式都在 `'use client'` 裡,且 `<Typewriter>` 用 `dynamic({ ssr:false })` 載入(`app/page.tsx`)。
2. MediaPipe 用 `await import()` 在 `start()` 內動態載入,不在模組頂層 import(`gestures.ts`)—— 型別 import 是 type-only,build 時會被抹掉。

結果:伺服器端永遠不會執行到瀏覽器 API,沒有 SSR 崩潰。

---

## 效能設計

- **熱路徑零 React**:按鍵 → 引擎直接操作 DOM ref,不 `setState`、不 render。
- **HUD 節流到 10fps**:`setInterval(100ms)` 拉一次 `getSnapshot()` + detector debug,完全在熱路徑之外(`typewriter.tsx:228-241`)。
- **偵測迴圈自控**:WaveDetector 跑自己的 `requestAnimationFrame`,只在影格更新時才 `detectForVideo`;`numHands:1`、優先 GPU delegate、失敗退 CPU(`gestures.ts:108-135, 166-180`)。
- **音效零延遲**:Web Audio 即時合成,免素材檔、免載入。

---

## 優雅降級

沒有 webcam、或權限被拒時,`WaveDetector.fail()` 把狀態設成 `denied`,但**打字 + Enter 換行照常運作**(`ENTER_RETURN_ENABLED`)。相機橫幅給非阻斷提示。揮手是加分的靈魂,不是打字的前提。

---

## 與 spec 的一處重要分歧:紙張模型

**spec v0.3(§4)描述的是「橫向字車」**:游標固定在打擊點,紙張/文字用 `transform: translateX()` 往左捲,超出畫面才需要換行。

**目前 `carriage.ts` 實作的是「靜態 A4 紙張」**:文字在一行內由左至右正常排版,行與行**由上而下**堆疊,換行就是把當前行提交、在下面長一條新行。原因寫在 `carriage.ts:5-9` —— **靠瀏覽器排版,CJK 全形字與中英混排才會自動量對**,不用手動算 char width。

這個分歧的連鎖影響:
- `doCarriageReturn()` 是**同步**的(沒有橫向歸位動畫要等),所以 RETURNING 幾乎是瞬時狀態。
- 超界判定改成「**量到的行寬** ≥ 右邊界」(`carriage.isOverflowing()` 用 `text.offsetWidth`),而不是 `caretCol × CHAR_WIDTH` 的算術。
- `CHAR_WIDTH` 只剩 Debug HUD 的參考值,不再參與排版。
- Backspace = **塗銷**(劃掉、保留欄位),不是刪除 —— 真打字機不能把墨水收回去(`carriage.ts:137-153`)。

文件層級的 spec 還停在 translateX 描述,**以本檔為準**。

---

## 載體與部署

- 現在:純前端 Next.js app。`getUserMedia` 需要 secure context,`next dev`(localhost)即滿足;部署到 Vercel(HTTPS)也滿足。
- 未來桌面版:`next.config.ts` 註解裡預留 `output:'export'` 靜態匯出,把 `out/` 餵給 Tauri。**目前是註解狀態、刻意延後**,所以現階段是一般 Next.js app,不是 static export(這點影響部署假設,別搞混)。
- **明確排除**:Chrome extension / 編輯器插件(spec §1/§8;延伸論證見 design doc)。沉浸式全螢幕 + webcam 與插件沙盒定位衝突。

---

## 擴充時的落點(給未來的你)

| 想加什麼 | 改哪裡 |
|----------|--------|
| 一個新的手感旋鈕 | `config.ts`:介面 + `defaultConfig` + `tunables` 各加一筆,面板自動長出來,**零額外接線** |
| 新音效 | `lib/audio.ts` 加一個 `playXxx`,引擎在對的轉移呼叫 |
| 改換行時機 / 防誤觸 | `engine.ts` 的 `canReturnNow()`(見 wave-tuning Part 6) |
| 改揮手判定演算法 | `lib/gestures.ts` `onResults`(例如改成要求來回擺動而非單向掃過) |
| 存檔 / 匯出 / 多紙張 | spec 列為 POC 之後;引擎已與框架無關,容易接 |
