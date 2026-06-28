/* =====================================================================
   lib/carriage.ts
   The paper model — pure DOM geometry, framework-agnostic.

   STATIC A4 SHEET (參考 vibe-text 的紙張邏輯):
   text flows 由左至右 within a line and lines stack 由上而下 down the page,
   exactly like a real sheet rolled into a typewriter. We lean on the browser
   to lay out each line, so CJK full-width glyphs and mixed CJK/Latin runs
   measure correctly with zero manual char-width math.

   Model:
     • Committed lines are <div.tw-line> stacked top→bottom in `content`.
     • The current line is the last child (<div.tw-line.tw-line--active>),
       holding the typed text, a dim IME composition preview, and an inline
       blinking caret at the strike point.
     • A line is "overflowing" once its rendered width crosses the right
       margin (OVERFLOW_WIDTH_FRACTION × content width) — that rings the bell
       and blocks further keys until a carriage return drops to a fresh line.
   ===================================================================== */

import type { Config } from "./config";

export interface CarriageElements {
  /** The writing surface root (typography is applied here). */
  app: HTMLElement;
  /** The A4 sheet (size is fixed in CSS; used for scroll-into-view). */
  page: HTMLElement;
  /** The inner content column where lines stack 由上而下. */
  content: HTMLElement;
  /** Hidden span used to keep an approximate char width for the HUD. */
  measure: HTMLElement;
}

const FALLBACK_CHAR_WIDTH = 18;

export class Carriage {
  /** Chars typed on the current active line (CJK counts as 1). */
  caretCol = 0;
  /** Approximate px-per-glyph — kept only for the debug HUD readout. */
  charWidth = FALLBACK_CHAR_WIDTH;
  /** Right-margin trigger in px (content width × OVERFLOW_WIDTH_FRACTION). */
  overflowThreshold = 0;

  /** The active line element and its inner text span (rebuilt per line). */
  private line!: HTMLElement;
  private text!: HTMLElement;
  private pending!: HTMLElement;
  private caret!: HTMLElement;

  constructor(
    private readonly els: CarriageElements,
    private readonly config: Config,
  ) {}

  /** Push CONFIG-driven font + size + line-height onto the sheet + CSS vars. */
  applyTypography(): void {
    const { content } = this.els;
    content.style.fontFamily = this.config.FONT_FAMILY;
    content.style.fontSize = `${this.config.FONT_SIZE_PX}px`;
    const root = document.documentElement;
    root.style.setProperty("--line-h", `${this.config.LINE_HEIGHT_PX}px`);
    root.style.setProperty("--shake-ms", `${this.config.SHAKE_MS}ms`);
  }

  /** Build the very first empty active line. */
  init(): void {
    this.els.content.replaceChildren();
    this.spawnActiveLine();
    this.measureCharWidth();
    this.computeLayout();
  }

  /** Approximate CHAR_WIDTH from 50 "字" so the HUD has a sane readout. */
  measureCharWidth(): void {
    if (this.config.CHAR_WIDTH_OVERRIDE != null) {
      this.charWidth = this.config.CHAR_WIDTH_OVERRIDE;
      return;
    }
    const m = this.els.measure;
    m.style.fontFamily = this.config.FONT_FAMILY;
    m.style.fontSize = `${this.config.FONT_SIZE_PX}px`;
    m.textContent = "字".repeat(50);
    const w = m.offsetWidth / 50;
    this.charWidth = w && Number.isFinite(w) ? w : FALLBACK_CHAR_WIDTH;
  }

  /** Recompute the right-margin threshold from the live content width. */
  computeLayout(): void {
    const contentWidth = this.els.content.clientWidth || 1;
    this.overflowThreshold = this.config.OVERFLOW_WIDTH_FRACTION * contentWidth;
  }

  /** Available inner width of the A4 content column (px). */
  contentWidth(): number {
    return this.els.content.clientWidth;
  }

  /* ---- the active line ---- */

  private spawnActiveLine(): void {
    const line = document.createElement("div");
    line.className = "tw-line tw-line--active";

    const text = document.createElement("span");
    text.className = "tw-active";

    const pending = document.createElement("span");
    pending.className = "tw-pending";

    const caret = document.createElement("span");
    caret.className = "tw-caret";
    caret.setAttribute("aria-hidden", "true");

    line.append(text, pending, caret);
    this.els.content.appendChild(line);

    this.line = line;
    this.text = text;
    this.pending = pending;
    this.caret = caret;
    this.caretCol = 0;
    this.scrollCaretIntoView();
  }

  /** Append one char to the active line, advancing the caret 由左至右.
      Each glyph is its own <span> so it can later be 塗銷 (struck out)
      individually, the way you'd cross out a typo on a real typewriter. */
  appendChar(ch: string): void {
    const glyph = document.createElement("span");
    glyph.className = "tw-char";
    glyph.textContent = ch;
    this.text.appendChild(glyph);
    this.caretCol += 1;
    this.scrollCaretIntoView();
  }

  /**
   * 塗銷: cross out the last not-yet-struck glyph on the active line (像真的
   * 在打字機上把打錯的字劃掉). The glyph stays in place and keeps its column —
   * it's marked struck, not deleted — so following text lands after it.
   * Returns false when there is nothing left to strike.
   */
  strikeLast(): boolean {
    const glyphs = this.text.children;
    for (let i = glyphs.length - 1; i >= 0; i--) {
      const glyph = glyphs[i] as HTMLElement;
      if (!glyph.classList.contains("tw-char--struck")) {
        glyph.classList.add("tw-char--struck");
        return true;
      }
    }
    return false;
  }

  /** Show the in-progress IME composition (注音/拼音) as a dim preview. */
  setPending(str: string): void {
    this.pending.textContent = str;
    if (str) this.scrollCaretIntoView();
  }

  /** Clear the composition preview (on commit / cancel). */
  clearPending(): void {
    this.pending.textContent = "";
  }

  /** Current active-line rendered width in px (text only, browser-measured). */
  lineWidthPx(): number {
    return this.text.offsetWidth;
  }

  /** True once the active line's text reaches the right margin. */
  isOverflowing(): boolean {
    return this.lineWidthPx() >= this.overflowThreshold;
  }

  /**
   * Carriage return: commit the current line and drop to a fresh one below
   * (由上而下). The finished line keeps its text; the caret + preview move to
   * the new active line.
   */
  newLine(): void {
    this.clearPending();
    this.line.classList.remove("tw-line--active");
    this.caret.remove();
    // Keep at least a zero-width space so empty lines still occupy a row.
    if ((this.text.textContent ?? "") === "") this.line.innerHTML = "&nbsp;";
    this.spawnActiveLine();
  }

  /** Blocked-key shake target. */
  get activeLineEl(): HTMLElement {
    return this.line;
  }

  /** Viewport rect of the blinking caret (to park the hidden IME input). */
  caretRect(): DOMRect {
    return this.caret.getBoundingClientRect();
  }

  /** Reset the whole sheet to a single empty line. */
  reset(): void {
    this.init();
  }

  /**
   * Serialize the sheet to plain text — one row per line, 由上而下.
   * 塗銷 (struck) glyphs are omitted so the export reads cleanly, and the
   * in-progress IME preview (.tw-pending) / caret are naturally excluded
   * because only committed .tw-char glyphs are collected. Trailing blank
   * rows (e.g. the empty active line the caret sits on) are trimmed.
   */
  serializeText(): string {
    const lines: string[] = [];
    for (const lineEl of Array.from(this.els.content.children)) {
      const glyphs = lineEl.querySelectorAll<HTMLElement>(
        ".tw-char:not(.tw-char--struck)",
      );
      let row = "";
      for (const g of Array.from(glyphs)) row += g.textContent ?? "";
      lines.push(row);
    }
    while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
    return lines.join("\n");
  }

  private scrollCaretIntoView(): void {
    // Keep the strike point visible as the page fills downward.
    this.line.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}
