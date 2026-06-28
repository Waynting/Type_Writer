# 打字機模擬器 — POC 開發文件

> **版本**：v0.3 (POC · Next.js + shadcn/ui)
> **目標**：用最低成本驗證「揮手換行 (carriage return)」這個核心互動到底好不好玩。
> **核心理念**：這不是一個寫作工具，而是一個**有觸覺與儀式感的打字體驗**。POC 的唯一任務是驗證靈魂機制 — 揮手歸位 — 是否成立。
>
> **v0.3 變更**：技術棧改為 **Next.js (App Router) + TypeScript + Tailwind + shadcn/ui**。互動設計與驗收標準完全不變。
> - **重要取捨**：打字機是純前端、單畫面、沉浸式體驗，用不到 Next.js 的 SSR/路由優勢 —— 這層框架比最小需求重。但採用它的回報是：① shadcn 的 `Slider`/`Switch` 讓我們把所有手感參數 (CONFIG) 做成**即時可調的螢幕面板**，直接服務 §5「調手感」這個 POC 的核心價值；② 之後要長成完整產品時框架已就位。
> - **架構底線**：核心打字機引擎（carriage 位移、狀態機、揮手判定）寫成**與框架無關的命令式 TS**（`lib/`），React 只負責外層 UI（調參面板、權限提示、HUD）。每次按鍵的熱路徑**不經過 React 重繪**，直接由引擎操作 DOM ref —— 避免把高頻互動塞進宣告式 render。

---

## 1. 為什麼先做 POC，而且先做網頁版

整個點子的賭注全押在一個假設上：**「打字 → 畫面橫移 → 超出畫面 → 在鏡頭前揮手 → 叮一聲 → carriage 歸位」這套互動，實際玩起來是爽的，不是麻煩的。**

這個假設只能靠手感驗證，文件講再多都沒用。所以 POC 的策略是：

1. **先用網頁把手感調對**（本文件範圍）— 最便宜，改一行存檔，Next 的 Fast Refresh 立刻看到結果；手感參數還能用螢幕滑桿即時調。
2. 手感確認後，再用 Tauri 包成桌面 app — 前端 React/TS 邏輯幾乎原封不動搬過去。

> **明確排除**：POC 階段**不做** Chrome extension。Extension 的舞台是「寄生在別人的網頁上」，而打字機是個獨立的全螢幕沉浸環境，兩者定位衝突；加上 Manifest V3 對背景持續運算與 webcam 存取限制很多，揮手偵測在 extension 裡會很彆扭。桌面 app 才是對的最終載體。

---

## 2. POC 範圍

### In Scope（這次一定要做）

| 功能 | 說明 |
|------|------|
| 全螢幕書寫畫面 | 單一輸入區，模擬紙張 |
| Carriage 橫移 | 每打一個字，「紙張」往左推（游標固定、文字往左捲），模擬打字機字車前進 |
| 超界偵測 | 當前行文字寬度超過畫面可視寬度時，進入「需要換行」狀態 |
| 揮手手勢偵測 | 透過 webcam 偵測手在鏡頭前的橫向揮動 |
| Carriage return 動作 | 偵測到揮手 → 播放「叮」鈴聲 → carriage 動畫歸位 → 換到下一行 |
| 打字音效 | 每次按鍵的喀噠聲（儀式感的一半在這） |
| 手感調參面板 | shadcn 滑桿即時調 CONFIG（服務 §5，POC 加分項） |

### Out of Scope（POC 不碰，留給之後）

- 存檔 / 讀檔 / 匯出
- 多種紙張材質、字體、音效主題
- 真實打字機的回退限制（不能刪改）
- 完整設定頁面（POC 只做即時調參浮層，不做持久化設定）
- 桌面打包（POC 跑在瀏覽器即可）
- Chrome extension

---

## 3. 技術選型

### POC（網頁 · Next.js + shadcn）

| 層 | 選擇 | 理由 |
|----|------|------|
| 框架 | **Next.js 15（App Router）+ TypeScript（strict）** | 使用者指定；`next dev` 跑在 `http://localhost`，天然滿足 webcam `getUserMedia` 的 secure-context 需求；之後可平滑長成產品 |
| UI 元件 | **shadcn/ui + Tailwind** | 用 `Slider`/`Switch`/`Card`/`Sheet`/`Alert` 把手感參數做成即時調參面板、權限提示、HUD —— 把「框架較重」轉成「調手感更爽」 |
| 手勢辨識 | **@mediapipe/tasks-vision** 的 `HandLandmarker` | 內建完整 TS 型別；**必須 client-only**（`ssr:false` 動態載入），自跑 `requestAnimationFrame` 迴圈呼叫 `detectForVideo`，對偵測頻率與延遲完整掌控 |
| 音效 | **Web Audio API（合成）** | 鈴聲與打字聲即時合成，免素材檔、零載入延遲、每個參數可即時調 |
| 動畫 | CSS `transform: translateX()` + transition | carriage 橫移與歸位用 transform，GPU 合成，效能最好 |
| 核心引擎 | **框架無關的命令式 TS（`lib/`）** | carriage/狀態機/揮手判定不寫進 React render；高頻熱路徑直接操作 DOM ref，React 只管外層 UI |

> **Next.js 的兩個鐵則（避免踩雷）**：
> 1. 所有碰 `window`/`document`/`navigator`/`AudioContext`/MediaPipe 的程式都在 `'use client'` 元件裡，且整個 `<Typewriter/>` 以 `next/dynamic` `{ ssr:false }` 載入，杜絕 SSR 期間存取瀏覽器 API 的崩潰。
> 2. MediaPipe 用 `await import('@mediapipe/tasks-vision')` 在 effect 內動態載入，不在模組頂層 import（避免被 SSR 拉進伺服器端）。

### 專案結構

```
Type_Wrter/
├── package.json
├── tsconfig.json
├── next.config.ts             # 之後給 Tauri 時設 output:'export' 靜態匯出
├── postcss.config.mjs
├── components.json            # shadcn 設定
├── README.md
├── typewriter-poc-spec.md     # 本文件
├── legacy/
│   └── index.html            # v0.1 已驗證的單檔版本，保留作參考
├── app/
│   ├── layout.tsx
│   ├── globals.css           # Tailwind + 主題 token + 紙張背景/游標/鈴鐺等自訂樣式
│   └── page.tsx              # 動態載入 <Typewriter/>（ssr:false）
├── components/
│   ├── typewriter.tsx        # 'use client' 主元件：建立 ref、在 effect 內接引擎、接鍵盤、掛揮手 callback、渲染外層 UI
│   ├── tuning-panel.tsx      # shadcn Sheet + Slider/Switch，綁定 live CONFIG（即時調手感）
│   ├── camera-banner.tsx     # shadcn Alert：載入中 / 權限被拒 的非阻斷提示
│   ├── debug-hud.tsx         # shadcn Card：state / caretCol / 揮手位移
│   └── ui/                   # shadcn 原語（button, slider, card, sheet, alert, switch…）
└── lib/
    ├── config.ts             # CONFIG 預設 + 型別、State 聯合型別（所有手感參數集中於此）
    ├── carriage.ts           # 紙張模型（靜態 A4：行內由左至右、行由上而下堆疊；append/塗銷字、量行寬判超界）。見 docs/architecture.md
    ├── audio.ts              # Web Audio 合成：playClack / playDing / playBlock
    ├── gestures.ts           # HandLandmarker 接入 + 揮手判定演算法，偵測到有效揮手時回呼
    └── engine.ts             # 狀態機控制器：把 carriage + audio + state 串起來，框架無關
```

> `lib/` 全是純 TS，可被 React 元件、未來的 Tauri、甚至測試直接呼叫。`components/` 只是把引擎掛上畫面 + 提供 shadcn 外層。`gestures.ts` 只負責「偵測到揮手就回呼」，由 caller 決定只在 OVERFLOW 時理會（誤觸防護）。

### 如何執行

```bash
# 一次性安裝依賴
npm install

# 開發（Fast Refresh，預設 http://localhost:3000）
npm run dev

# 型別檢查 + 正式建置
npm run build
```

用 **Chrome** 開 `http://localhost:3000`，首次會跳出 webcam 權限請求，按允許。
**注意**：webcam 的 `getUserMedia` 需要 secure context；`next dev` 跑在 `localhost` 已滿足。沒有 webcam（或拒絕授權）時，Step 1–3 仍可完整使用，換行用 Enter 暫代（見 §5、§9）。

### 最終桌面版（POC 驗證後）

| 層 | 選擇 | 理由 |
|----|------|------|
| 殼 | **Tauri**（Rust + 前端 web tech） | 打包體積小（數 MB vs Electron 上百 MB），適合常駐小工具 |
| 前端 | **沿用 POC 的 Next.js 前端** | 設 `next.config` `output:'export'` 做靜態匯出，把 `out/` 給 Tauri；純前端 App 完全相容 |
| Webcam | Tauri 內建 webview 存取媒體裝置 | 桌面環境權限單純，手勢辨識是 first-class |

---

## 4. 核心互動邏輯

整個體驗是一個狀態機。把它想清楚，程式就好寫。`lib/config.ts` 用聯合型別釘死狀態，`lib/engine.ts` 實作轉移（命令式、不經 React）。

```
        打字           打字              揮手
[NEUTRAL] ──→ [TYPING] ──→ [OVERFLOW] ──────→ [RETURNING] ──→ [NEUTRAL]
   ↑           (橫移)      (等待揮手)    (播鈴聲+歸位動畫)      ↓
   └──────────────────────────────────────────────────────────┘
```

### 狀態說明

- **NEUTRAL**：游標在行首，等待輸入。
- **TYPING**：使用者打字中，每個按鍵讓 carriage 往左移動一個字寬，同時播喀噠聲。
- **OVERFLOW**：當前行寬度 ≥ 可視寬度閾值。畫面給出視覺提示（鈴鐺圖示亮起、邊緣微微變色），提醒「該揮手了」。**此狀態下繼續打字應被擋下並給負回饋**（模擬真實打字機字車到底）。
- **RETURNING**：偵測到有效揮手手勢。依序執行：① 播放「叮」鈴聲 → ② carriage 以動畫滑回行首 → ③ 文字游標換到下一行 → ④ 回到 NEUTRAL。

### Carriage / 紙張模型（實作決策）

> ⚠️ **已過時 — 實作已演化，以 `docs/architecture.md` 為準。**
> 本節描述的是「橫向 translateX 字車」（游標固定、紙張往左捲）。實際的
> `lib/carriage.ts` 已改成 **靜態 A4 紙張**：文字在行內由左至右正常排版、
> 行由上而下堆疊，靠瀏覽器排版讓 CJK 全形字與中英混排自動量對。連帶影響：
> 換行 `doCarriageReturn()` 是同步的（無橫向歸位動畫）、超界改用「量到的行寬
> ≥ 右邊界」、`CHAR_WIDTH` 只剩 HUD 參考值、Backspace 是塗銷而非刪除。
> 完整說明見 `docs/architecture.md`「與 spec 的一處重要分歧：紙張模型」。

- **游標固定在「打擊點」(strike point)，紙張/文字往左捲**。這是真打字機的模型（字錘固定點擊打、字車帶著紙往左走），游標渲染與超界數學都最單純。
- 等寬字型（`'Courier New', ui-monospace, monospace`），每個字元前進固定 `CHAR_WIDTH` px。
- `caretCol` = 當前行已打字數；`activeText` 左錨在 carriage 內 local x=0，右緣（打字位置）在 local x = `caretCol * CHAR_WIDTH`。
- 把右緣釘在固定游標螢幕 x = `GUIDE_X` 之下：**`carriage.translateX = GUIDE_X - caretCol * CHAR_WIDTH`**。caretCol=0 時行首在 GUIDE_X；打字使 translateX 越來越負 → 文字往左流。
- `GUIDE_X = GUIDE_X_FRACTION * innerWidth`（預設 0.6）。`CHAR_WIDTH` **在初始化時量測**（隱藏 span 放 50 個 "M"，`offsetWidth/50`），可被 `CHAR_WIDTH_OVERRIDE` 覆寫。
- 換行時把當前行文字提交進 history（左對齊、`white-space:nowrap`），caretCol 歸 0、清空 active；只有當前行用 translateX，已提交行靜止。

### 揮手偵測判定（關鍵）

這是最容易做爛的地方，POC 要特別調。封裝在 `lib/gestures.ts`：

- 取 **手掌中心 x**：對 `PALM_LANDMARKS = [0,5,9,13,17]`（手腕 + 四指 MCP）的 x 取平均，比單一指尖穩。鏡像處理：`x = MIRROR_X ? (1 - rawX) : rawX`。
- 維護一個滑動時間窗 buffer（`{t, x}`），丟掉超過 `WAVE_WINDOW_MS`（300–500ms）的樣本。
- 窗內 `x` 位移（`max - min`）超過 `WAVE_X_FRACTION`（畫面寬度 30%）→ 判定一次有效揮手。
- **冷卻時間 (debounce)**：一次揮手觸發後鎖定 `WAVE_COOLDOWN_MS`（1–2 秒）不再接受新揮手，避免一揮被判成多次。觸發後清空 buffer。
- **方向可設定**：`WAVE_DIRECTION = 'any' | 'ltr' | 'rtl'`。預設 `'any'`（只看位移大小）避免前鏡頭鏡像造成「揮錯邊才觸發」的困惑；手感對了再試 `'rtl'` 呼應真實 carriage return 方向。
- **誤觸防護**：caller **只在 OVERFLOW 狀態才理會揮手**回呼；進入 OVERFLOW 時清空 buffer，使早於 overflow 的手部移動不會瞬間觸發。NEUTRAL/TYPING 時手在鏡頭前晃完全無作用。

---

## 5. 開發步驟（建議順序）

刻意把「最能驗證靈魂」的步驟往前排，讓你最快撞到「這到底好不好玩」這個問題。每一步對應一個或數個模組，且都能獨立跑起來測。

### Step 0 — 專案骨架
- `create-next-app`（App Router + TS + Tailwind），`shadcn init`，加入需要的 shadcn 元件。
- `app/page.tsx` 以 `next/dynamic({ ssr:false })` 載入 `<Typewriter/>`。

### Step 1 — 靜態畫面與打字橫移（`lib/carriage.ts` + `components/typewriter.tsx` + `globals.css`）
- 做出全螢幕紙張畫面 + 固定游標。
- document keydown 接字，實作每打一字 carriage 往左 `translateX`。
- **此時先不接 webcam**（`USE_WEBCAM=false`），換行用 Enter 暫代，純粹確認橫移手感與視覺對不對。

### Step 2 — 音效（`lib/audio.ts`）
- 加上打字喀噠聲與換行「叮」鈴聲（Web Audio 合成）。
- AudioContext 在首次 keydown 的使用者手勢中建立/resume（autoplay policy）。
- 調延遲，確保按鍵與聲音同步。儀式感從這裡開始浮現。

### Step 3 — 超界偵測與 OVERFLOW 狀態（`lib/engine.ts`）
- 計算當前行寬，超過 `OVERFLOW_WIDTH_FRACTION * innerWidth` 進入 OVERFLOW。
- 加視覺提示（鈴鐺亮起 / 邊緣變色）。
- OVERFLOW 時擋下繼續打字（`preventDefault` + 悶響 `playBlock` + 抖動）。

### Step 4 — 接 webcam + 手勢辨識（靈魂步驟，`lib/gestures.ts`）
- 動態 import `@mediapipe/tasks-vision` 的 `HandLandmarker`，自跑 rAF 迴圈取得 landmark。
- 實作揮手判定邏輯（見 §4）。
- 把 Enter 暫代換成真正的揮手觸發（Enter 仍保留在 `ENTER_RETURN_ENABLED` flag 後）。
- **這步做完就能回答最核心的問題：揮手換行，爽嗎？**

### Step 5 — 調手感（`components/tuning-panel.tsx`）
- shadcn `Slider`/`Switch` 綁定 live CONFIG：揮手閾值、冷卻時間、carriage 歸位動畫速度與緩動、鈴聲時機、音量。
- 改滑桿即時生效（引擎讀的是同一份可變 CONFIG），不用重載頁面。
- 這步沒有捷徑，就是一直玩一直改。POC 的價值全在這裡 —— 即時調參面板就是為了讓這步零摩擦。

### Step 6（POC 通過後）— Tauri 打包
- 設 `output:'export'` 靜態匯出，`out/` 給 Tauri，驗證 webcam 在桌面環境正常。

---

## 6. 驗收標準（POC 算成功的條件）

POC 不是要做完整產品，是要回答一個 yes/no 問題。以下全部成立才算過：

- [ ] 打字時 carriage 流暢橫移，視覺上像打字機字車前進，不卡頓（transform-only、GPU 合成、60fps、熱路徑不經 React 重繪）。
- [ ] 行滿時有清楚的「該換行了」提示，且擋住繼續打字。
- [ ] 在鏡頭前揮手能**穩定**觸發 carriage return（誤觸率低、漏判率低）；一揮一次（冷卻生效）；NEUTRAL/TYPING 揮手無作用。
- [ ] 揮手 → 叮 → 歸位 的時序流暢，有「啪一下回到位」的滿足感。
- [ ] **主觀判定**：你自己（和找幾個人試）連續打一兩段文字，覺得揮手這個動作是「酷 / 好玩」而不是「麻煩 / 想關掉」。

最後一條是真正的決勝點。如果揮手玩起來是負擔，那這個點子就要重新想（例如改成可選機制、或調整觸發方式）；如果是爽的，就值得繼續往桌面 app 投資。

---

## 7. 已知風險與待驗證問題

| 風險 | 說明 | POC 如何處理 |
|------|------|--------------|
| 揮手太累 / 太麻煩 | 連續書寫時頻繁舉手可能變負擔 | 這正是 POC 要驗證的核心，別預設答案，做出來真的試 |
| 手勢誤判 | 一般打字時手部移動被誤判為揮手 | 限定只在 OVERFLOW 狀態接受揮手 + 冷卻時間 + 進 OVERFLOW 清 buffer |
| webcam 延遲 | 手勢辨識到觸發之間有 lag，破壞手感 | tasks-vision `delegate:'GPU'`、自控 rAF 頻率、`numHands:1`、簡化判定邏輯 |
| SSR 崩潰 | 在伺服器端碰 `window`/MediaPipe 會炸 | `<Typewriter/>` 用 `ssr:false` 動態載入；MediaPipe 在 effect 內動態 import |
| 鏡像方向混淆 | 前鏡頭畫面鏡像，揮手方向對不上 | 預設 `WAVE_DIRECTION='any'`（只看位移大小），`MIRROR_X` 處理資料側，預覽窗 CSS `scaleX(-1)` 只影響顯示 |
| secure context | `getUserMedia` 在 `file://` 被擋 | 用 `next dev`（localhost）即滿足 |
| React 重繪拖累手感 | 每次按鍵都 setState 會掉幀 | 熱路徑走 `lib/` 引擎直接操作 DOM ref；React 只管調參面板/HUD 等低頻 UI（HUD 更新節流） |
| 光線 / 背景干擾 | 手勢辨識在暗處或雜亂背景失準 | POC 先在正常光線下驗證，光線強健性留到後期 |
| 長文書寫的疲勞 | 揮手對短文有趣，長文可能難受 | POC 用短段落驗證即可，長文場景列為後續觀察 |

---

## 8. 下一步

1. 依本文件 Step 0–5 完成 Next.js + shadcn 網頁 POC。
2. 找自己 + 2–3 人實際試打，針對 §6 最後一條主觀判定收集反應；用調參面板現場微調手感。
3. **決策點**：
   - 揮手好玩 → 進 Step 6，靜態匯出餵給 Tauri 桌面化，並開始規劃 v1 功能（存檔、自訂音效/紙張、匯出）。
   - 揮手是負擔 → 回到設計，考慮替代觸發方式或把揮手改為可選風格。
4. Chrome extension 的決定**延後到桌面版 v1 之後**再評估，且僅在「輕量網頁打字音效」這個縮小定位下才考慮。
