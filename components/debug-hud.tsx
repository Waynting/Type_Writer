"use client";

/* =====================================================================
   components/debug-hud.tsx
   shadcn Card live readout: state / caretCol / wave displacement (spec §3).
   Fed by a throttled snapshot from the parent — never on the hot path.
   ===================================================================== */

import type { EngineSnapshot } from "@/lib/engine";
import { Card } from "@/components/ui/card";

export interface HudData extends EngineSnapshot {
  waveDisplacement: number;
  waveSamples: number;
  waveThreshold: number;
}

interface DebugHudProps {
  data: HudData;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

export function DebugHud({ data }: DebugHudProps) {
  return (
    <Card
      size="sm"
      className="fixed top-4 left-4 z-50 w-56 gap-1 bg-popover/85 p-3 font-mono text-[11px] backdrop-blur-sm"
    >
      <Row label="state" value={data.state} />
      <Row label="caretCol" value={String(data.caretCol)} />
      <Row
        label="lineW / margin"
        value={`${data.lineWidthPx} / ${data.overflowThresholdPx}px`}
      />
      <Row
        label="charW / pageW"
        value={`${data.charWidth.toFixed(2)} / ${data.guideX}px`}
      />
      <Row
        label="wave dx"
        value={`${data.waveDisplacement.toFixed(3)} (need ${data.waveThreshold.toFixed(2)})`}
      />
      <Row label="samples" value={String(data.waveSamples)} />
    </Card>
  );
}
