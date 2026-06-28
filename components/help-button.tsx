"use client";

/* =====================================================================
   components/help-button.tsx
   A small "?" button pinned to the bottom-right corner. Clicking it opens
   a lightweight modal with 使用說明 (usage instructions). Plain React +
   Tailwind (no Dialog primitive needed); closes on backdrop click or Esc.
   ===================================================================== */

import { useEffect, useState } from "react";
import { HelpCircle, X } from "lucide-react";

import { Button } from "@/components/ui/button";

/** One instruction row: a key/control chip + what it does. */
function Item({ keys, children }: { keys: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <kbd className="mt-0.5 inline-flex min-w-16 shrink-0 justify-center rounded-md border border-border bg-muted px-2 py-1 font-mono text-xs text-foreground shadow-sm">
        {keys}
      </kbd>
      <span className="text-sm leading-relaxed text-foreground">{children}</span>
    </li>
  );
}

export function HelpButton() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <Button
        variant="outline"
        size="icon"
        aria-label="使用說明 / Help"
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-50 rounded-full bg-popover/85 shadow-md backdrop-blur-sm"
      >
        <HelpCircle />
      </Button>

      {open ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="使用說明"
            className="relative w-full max-w-md rounded-xl border border-border bg-popover p-6 text-popover-foreground shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="關閉 / Close"
              onClick={() => setOpen(false)}
              className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X className="size-4" />
            </button>

            <h2 className="mb-1 text-lg font-semibold">使用說明</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              像真的打字機一樣打字 —— 紙張只進不退。
            </p>

            <ul className="flex flex-col gap-3">
              <Item keys="打字">
                直接輸入即可，支援中文輸入法（注音／拼音）。
              </Item>
              <Item keys="Enter">
                換行；碰到右邊界鈴響後，也可以對著相機{" "}
                <span className="font-medium">揮手</span> 換行。
              </Item>
              <Item keys="Backspace">
                塗銷上一個字 —— 把打錯的字劃掉，不會真的刪除，就像在真的打字機上一樣。
              </Item>
              <Item keys="Tab">段首縮排（兩個全形空格）。</Item>
              <Item keys="右上">調整面板：字體、字級、行距、音量等都能即時調。</Item>
              <Item keys="右下">匯出文字：下載 .txt／.md，或複製到剪貼簿。</Item>
              <Item keys="左下">相機狀態；揮手換行需要開啟相機。</Item>
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
