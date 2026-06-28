"use client";

/* =====================================================================
   components/export-button.tsx
   A small "⬇" button pinned to the bottom-right corner (next to Help).
   Clicking it opens a lightweight menu to 匯出 the typed document as a
   .txt / .md file, or copy it to the clipboard. Plain React + Tailwind
   (matches help-button.tsx); closes on Esc or an outside click.

   The text is pulled lazily via getText() at click time, so it always
   reflects the live sheet without React re-rendering on every keystroke
   (typing stays off the React path — spec §3).
   ===================================================================== */

import { useEffect, useRef, useState } from "react";
import { Check, Clipboard, Download, FileText } from "lucide-react";

import { Button } from "@/components/ui/button";

interface ExportButtonProps {
  /** Pulls the current document text from the engine at click time. */
  getText: () => string;
}

/** Trigger a client-side download of `text` as a named file. */
function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** typewriter-YYYYMMDD-HHMM.<ext> — a sortable, human-readable filename. */
function stampedName(ext: string): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  return `typewriter-${stamp}.${ext}`;
}

function MenuItem({
  icon,
  onClick,
  zh,
  en,
}: {
  icon: React.ReactNode;
  onClick: () => void;
  zh: string;
  en: string;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-accent hover:text-foreground"
    >
      <span className="text-muted-foreground">{icon}</span>
      <span className="flex flex-col leading-tight">
        <span className="text-sm">{zh}</span>
        <span className="text-xs text-muted-foreground">{en}</span>
      </span>
    </button>
  );
}

export function ExportButton({ getText }: ExportButtonProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close on Esc or an outside click while the menu is open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const onDownload = (ext: string, mime: string) => {
    downloadText(stampedName(ext), getText(), mime);
    setOpen(false);
  };

  const onCopy = () => {
    void navigator.clipboard?.writeText(getText()).then(() => {
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 900);
    });
  };

  return (
    <div ref={rootRef} className="fixed bottom-4 right-14 z-50">
      <Button
        variant="outline"
        size="icon"
        aria-label="匯出 / Export"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-full bg-popover/85 shadow-md backdrop-blur-sm"
      >
        <Download />
      </Button>

      {open ? (
        <div
          role="menu"
          aria-label="匯出選項 / Export options"
          className="absolute bottom-11 right-0 w-48 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-2xl"
        >
          <MenuItem
            icon={<FileText className="size-4" />}
            onClick={() => onDownload("txt", "text/plain")}
            zh="下載 .txt"
            en="Download .txt"
          />
          <MenuItem
            icon={<FileText className="size-4" />}
            onClick={() => onDownload("md", "text/markdown")}
            zh="下載 .md"
            en="Download .md"
          />
          <MenuItem
            icon={
              copied ? (
                <Check className="size-4 text-emerald-600" />
              ) : (
                <Clipboard className="size-4" />
              )
            }
            onClick={onCopy}
            zh={copied ? "已複製" : "複製文字"}
            en={copied ? "Copied" : "Copy text"}
          />
        </div>
      ) : null}
    </div>
  );
}
