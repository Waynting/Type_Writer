"use client";

/* =====================================================================
   components/landing.tsx
   The intro / landing screen shown before the typewriter mounts. It sets
   expectations up front — bilingual (中文 / English):

     1. 不必開鏡頭 — 揮手換行只是趣味，按 Enter 效果完全一樣。
        No camera needed — waving just returns the carriage; Enter does
        the exact same thing.
     2. 不會上傳影片 — 鏡頭只在本機即時處理，絕不錄影或上傳。
        Nothing is uploaded — the camera feed is processed locally only.

   Clicking 開始書寫 / Start mounts the typewriter (and only then does any
   camera/audio init happen — see app/page.tsx).
   ===================================================================== */

import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";

interface LandingProps {
  /** Dismiss the landing and mount the typewriter. */
  onStart: () => void;
}

/** A small keycap chip (e.g. Enter), warm-toned to match the paper. */
function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="mx-0.5 inline-flex items-center rounded border border-[#c8b48b] bg-[#efe7d4] px-1.5 py-0.5 text-xs font-semibold text-[#4a3c28] shadow-sm">
      {children}
    </kbd>
  );
}

/** One bullet: an icon + a bilingual heading + zh / en explanation lines. */
function Point({
  icon,
  zhTitle,
  enTitle,
  zh,
  en,
}: {
  icon: React.ReactNode;
  zhTitle: string;
  enTitle: string;
  zh: React.ReactNode;
  en: React.ReactNode;
}) {
  return (
    <li className="flex gap-3.5">
      <span className="mt-0.5 shrink-0 text-[#8a6d3b]">{icon}</span>
      <div className="text-sm leading-relaxed">
        <p className="font-semibold text-[#2c2317]">
          {zhTitle} <span className="text-[#9a8358]">·</span> {enTitle}
        </p>
        <p className="mt-1 text-[#5c4d34]">{zh}</p>
        <p className="mt-1 text-[#7d6c4d]">{en}</p>
      </div>
    </li>
  );
}

export function Landing({ onStart }: LandingProps) {
  return (
    <div
      className="fixed inset-0 overflow-auto font-mono"
      style={{
        background:
          "radial-gradient(ellipse at 50% -10%, #6b5743 0%, #483a2b 55%, #2c2218 100%)",
      }}
    >
      <div className="flex min-h-full items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-sm bg-[#f7f1e2] px-8 py-10 text-[#2c2317] shadow-[0_2px_5px_rgba(0,0,0,0.25),0_22px_60px_rgba(0,0,0,0.5)]">
          <h1 className="text-2xl font-bold tracking-tight">
            打字機 <span className="text-[#9a8358]">·</span> Typewriter
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6b5a40]">
            像真的打字機一樣打字 —— 紙張只進不退。
            <br />
            Type like a real typewriter — the paper only ever moves forward.
          </p>

          <div className="my-7 h-px bg-[#d8ccae]" />

          <ul className="flex flex-col gap-6">
            <Point
              icon={<KeyRound className="size-5" />}
              zhTitle="不必開鏡頭"
              enTitle="No camera needed"
              zh={
                <>
                  對著鏡頭揮手換行只是額外的趣味；直接按 <Kbd>Enter</Kbd>{" "}
                  就能換行，效果完全一樣。
                </>
              }
              en={
                <>
                  Waving at the camera to return the carriage is just for fun —
                  pressing <Kbd>Enter</Kbd> does exactly the same thing.
                </>
              }
            />
            <Point
              icon={<ShieldCheck className="size-5" />}
              zhTitle="不會上傳影片"
              enTitle="Nothing is uploaded"
              zh={
                <>
                  若你選擇開啟鏡頭，畫面只會在你的裝置上即時處理，
                  <span className="font-semibold text-[#2c2317]">
                    不會錄影、不會儲存、也不會上傳任何影片或畫面
                  </span>
                  。
                </>
              }
              en={
                <>
                  If you turn the camera on, the feed is processed live on your
                  device only —{" "}
                  <span className="font-semibold text-[#2c2317]">
                    no video is ever recorded, stored, or uploaded anywhere
                  </span>
                  .
                </>
              }
            />
          </ul>

          <button
            type="button"
            onClick={onStart}
            autoFocus
            className="mt-9 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#2c2317] px-5 py-3 text-sm font-semibold text-[#f7f1e2] shadow-md transition-colors hover:bg-[#43372b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8a6d3b]"
          >
            開始書寫 <span className="opacity-60">·</span> Start writing
            <ArrowRight className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
