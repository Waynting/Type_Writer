# 揮手換行：調校指南 + 換行時機設計

> 對象：Type_Wrter 的揮手判定(`lib/gestures.ts`)與其調校旋鈕(`lib/config.ts`)。
> 兩個目的：① 教你怎麼把揮手調到「連揮 10 次 ≥9 中、打字不誤觸」可錄影的程度；
> ② 討論一個設計問題 —「不一定要把行打滿才能揮手換行」。

---

## Part 1 — 揮手是怎麼被判定的

每一幀,`WaveDetector.onResults`(`lib/gestures.ts:190`)做這幾件事:

1. **取手掌中心 x**:對 `PALM_LANDMARKS = [0,5,9,13,17]`(手腕 + 四指根 MCP)的 x 取平均,比單一指尖穩(`palmCenterX`, `:182`)。x 是正規化座標 0~1(畫面最左 0、最右 1);`MIRROR_X=true` 會做 `1 - raw`,讓自拍鏡像看起來自然。
2. **推進滑動時間窗**:把 `{t, x}` 丟進 buffer,丟掉超過 `WAVE_WINDOW_MS` 的舊樣本(`:203-205`)。
3. **算位移**:窗內 `x` 的 `max - min`,就是 `displacement`(`:224`)。這是整個判定的核心數字。
4. **過四道閘**(`:227-236`,任何一道不過就不觸發):
   1. `shouldAccept()` — 目前 = 只在 **OVERFLOW** 狀態才收(`engine.ts:73`)。**這是你打字時不會誤觸的主因。**
   2. **冷卻** — 距上次揮手不到 `WAVE_COOLDOWN_MS` 就忽略(一揮一次)。
   3. **位移門檻** — `displacement < WAVE_X_FRACTION` 就不算。**這是主要的靈敏度旋鈕。**
   4. **方向** — 預設 `any`(只看位移大小);設 `ltr`/`rtl` 才看方向(峰值在谷值之後 = 由左到右)。
5. 四道全過 → `lastWaveTime = now`、清空 buffer、呼叫 `onWave`(`:238-241`)→ 引擎 `doCarriageReturn()`。

> 小提醒:目前這其實是一個 **swipe(單向掃過)偵測器**,不是真正的「來回揮動」偵測器 —— 它只看位移大小。這對誤觸/穩定度有影響,Part 6 會談。

---

## Part 2 — 怎麼調(核心方法:用數字,不要用猜的)

**Debug HUD 會即時顯示 `displacement`**(`getDebug()`,`gestures.ts:64`),而且這個數字在閘門**之前**就算好了(`:224`),所以你在**任何狀態**揮手都看得到它。調揮手的整個方法就是盯著這個數字調。

### 校準流程(約 15 分鐘)

1. `npm run dev`,確認 Debug HUD 開著(`DEBUG_HUD` 預設 on)。
2. **量你的自然揮手值**:用你想當「換行」的那個動作揮 5~10 次,盯著 HUD 的 `displacement` 峰值。假設你舒服地揮一次大概到 **0.45**。
3. **設門檻**:把 `WAVE_X_FRACTION`(面板 "Wave detection" 第一個 slider)設成峰值的 **6~7 成**,例如 **0.3**。真揮手一定過,小晃動(displacement 通常 0.05~0.1)不會過。
4. **驗誤觸**:手放回鍵盤正常打字,看 `displacement` 會不會逼近門檻;會的話把 `WAVE_X_FRACTION` 再往上拉。

達到「連揮 10 次 ≥9 中、打字不誤觸」就過關,可以錄影。改面板滑桿**即時生效不用重載**(config 是同一份 mutable 物件,引擎與偵測器直接讀)。

---

## Part 3 — 症狀 → 轉哪個鈕

| 症狀 | 調哪個 | 往哪轉 |
|------|--------|--------|
| 揮了沒反應(漏判) | `WAVE_X_FRACTION` | 調**低**;或 `WAVE_WINDOW_MS` 調**高**(給慢揮更多時間累積位移) |
| 打字 / 移手時亂觸發 | `WAVE_X_FRACTION` | 調**高** |
| 一揮觸發兩次 | `WAVE_COOLDOWN_MS` | 調**高**(預設 1500ms) |
| 反應慢半拍 | `WAVE_WINDOW_MS` | 調**低**(預設 400ms) |
| 揮錯邊才觸發 / 方向怪 | `WAVE_DIRECTION` / `MIRROR_X` | 先確認 `any`(預設);要方向感再試 `rtl` |

面板 "Wave detection" 組就有前四個鈕。

---

## Part 4 — 不在面板上、但有時要動的鈕(改 `lib/config.ts` 預設值)

- **`MIN_DET_CONF` / `MIN_TRK_CONF`**(都 0.5):MediaPipe 偵測 / 追蹤信心。**暗處或雜亂背景偵測不到手** → 調低到 0.3~0.4(代價:偵測變吵)。光線好維持 0.5。
- **`WAVE_MIN_SAMPLES`**(3):窗內至少幾個樣本才評估(`gestures.ts:207`)。揮太快、手只入鏡一兩幀就被忽略 → 降到 2;想擋單幀雜訊 → 升到 4~5(代價:多一點延遲)。

---

## Part 5 — 一個一定要知道的坑

`WAVE_X_FRACTION` 是「**畫面寬度的比例**」,不是固定物理距離。**你坐越近鏡頭,同樣的手部動作占畫面比例越大、越容易觸發。** 所以調的時候,要坐在你**之後真的會用 / 會錄影的那個距離**,否則調好的門檻換個坐姿就不準。錄影前先用那個距離複測一次。

---

## Part 6 — 設計：不一定要「滿了」才能揮手換行

### 結論先講:你說得對,「滿了才能揮手」是個不必要的限制

現況:揮手只在 `OVERFLOW`(行被打滿)時才被接受 —— `shouldAccept = () => engine.isOverflow()`(`typewriter.tsx:74` → `engine.ts:73`)。意思是你**不能主動**用揮手斷行,只能等機器逼你斷。想主動換行(段落結束、刻意短行)只能按 Enter,而 Enter 破壞了「揮手」這個儀式 —— 偏偏揮手才是這產品的靈魂。

真打字機可以**任何時候**拍下 carriage return 桿:段落結束、一句話想單獨成行、隨你。強迫使用者把行打滿才能揮,等於把「揮手」從『我命令機器』變成『機器逼我做的雜事』。對一個賣儀式感的東西,這是反的。

### 問題的根:OVERFLOW 閘做了兩件不該綁在一起的事

目前 `OVERFLOW` 這個狀態同時承擔兩個**本來該分開**的職責:

1. **「行滿了,你必須換行」** —— 真打字機字車到底的物理限制(該保留,連同擋字 + 邊界提示的儀式)。
2. **「打字時別誤觸」** —— 純粹的防誤觸守衛。

把兩者綁在一個狀態上,代價就是:你為了防誤觸,順帶禁掉了「主動揮手換行」。但這兩件事可以拆開 —— 防誤觸不必靠「行滿」,可以靠「**你現在沒在打字**」。

### 建議改法

#### 選項 1（最簡單，先用開關感覺兩種手感）

加一個 config flag `WAVE_REQUIRES_OVERFLOW`(預設 `true` 維持現況),在面板 Flags 組加一個 switch,讓你即時切換、A/B 感覺。

```ts
// lib/config.ts —— 介面與預設各加一行
WAVE_REQUIRES_OVERFLOW: boolean;   // interface
WAVE_REQUIRES_OVERFLOW: true,      // defaultConfig

// tunables 的 "Flags" 組加一個
{ key: "WAVE_REQUIRES_OVERFLOW", label: "Wave only when full 滿了才收揮手", kind: "switch" },
```

```ts
// lib/engine.ts —— 用一個方法取代直接判 isOverflow
canReturnNow(): boolean {
  if (this.state === "RETURNING") return false;          // 動畫中不收
  if (this.config.WAVE_REQUIRES_OVERFLOW) return this.state === "OVERFLOW";
  return true;  // 任何狀態都可揮手換行;靠 cooldown + 位移門檻擋誤觸
}
```

```ts
// components/typewriter.tsx —— startDetector 裡那行 shouldAccept 改成
shouldAccept: () => engineRef.current?.canReturnNow() ?? false,
```

關掉 `WAVE_REQUIRES_OVERFLOW` 後,任何時候揮手都能換行。OVERFLOW 的擋字 + 邊界提示**照舊保留**(那段在 `commitText` 的 `:100-104`,跟揮手閘無關),所以「行滿時的字車到底感」不會消失,你只是**多了**提早主動換行的自由。

#### 選項 2（更穩，建議當最終預設）：打字中不收、停手才收

選項 1 全開的唯一風險:你打字時手在鏡頭前大幅移動,可能誤觸。更好的守衛不是「行滿」,而是「**最近沒在打字**」——打字中閘關上,停手約半秒才開:

```ts
// lib/engine.ts
private lastCommitTime = 0;
// commitText() 裡每次成功 appendChar 後:
this.lastCommitTime = performance.now();

canReturnNow(): boolean {
  if (this.state === "RETURNING") return false;
  if (this.state === "OVERFLOW") return true;                       // 行滿:強制換行照舊
  if (this.config.WAVE_REQUIRES_OVERFLOW) return false;             // 想關掉自由時
  return performance.now() - this.lastCommitTime > this.config.WAVE_IDLE_MS; // 例如 500ms
}
```

效果:**手指在飛 = 不收揮手(防誤觸);你停下來、抬手一揮 = 換行(自由)；行滿 = 一樣強制 + 擋字(儀式)。** 三種情境都對。

### 還想更穩的話(POC 之後再說)

目前偵測器是「單向掃過」就觸發(只看位移大小)。要徹底降誤觸,可改成要求**真正的來回揮動**(窗內方向至少反轉一次),而不是手掃過一次就算。這是 `gestures.ts` 判定邏輯的改動,比上面兩個選項大,列為日後優化,POC 階段先用「停手才收」就夠。

### 我的建議

先用**選項 1** 開個開關,自己關掉「滿了才收」感覺一下提早揮手換行爽不爽 —— 我幾乎確定那才是你要的手感。確認後,把守衛換成**選項 2** 的「停手才收」當正式預設,既自由又不誤觸。OVERFLOW 的擋字/邊界提示全程保留,當作「右邊界鈴」的硬限制,不是換行的唯一觸發點。
