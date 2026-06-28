"use client";

/* =====================================================================
   components/tuning-panel.tsx
   shadcn Sheet rendered generically from lib/config.ts `tunables`.

   The panel mutates the *live* config object by reference, then calls
   onChange(key) so the host can apply side effects (relayout, webcam
   on/off). It is non-modal with no backdrop, so you can keep typing to
   feel each change in real time (spec §5).
   ===================================================================== */

import { useReducer } from "react";
import { SlidersHorizontal, RotateCcw } from "lucide-react";

import {
  type Config,
  type Tunable,
  defaultConfig,
  setConfigValue,
  tunables,
} from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface TuningPanelProps {
  /** The live, mutable config object (shared by reference with the engine). */
  config: Config;
  /** Called after any knob changes so the host can apply side effects. */
  onChange: (key: keyof Config) => void;
}

function decimals(step: number): number {
  if (Number.isInteger(step)) return 0;
  return (step.toString().split(".")[1] ?? "").length;
}

export function TuningPanel({ config, onChange }: TuningPanelProps) {
  // Mutating a ref doesn't trigger React — force a re-render to reflect values.
  const [, force] = useReducer((x: number) => x + 1, 0);

  function commit(key: keyof Config, value: number | boolean | string) {
    setConfigValue(config, key, value);
    force();
    onChange(key);
  }

  function resetAll() {
    for (const group of tunables) {
      for (const item of group.items) {
        setConfigValue(
          config,
          item.key,
          defaultConfig[item.key] as number | boolean | string,
        );
        onChange(item.key);
      }
    }
    force();
  }

  return (
    <Sheet modal={false}>
      <SheetTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            aria-label="Open tuning panel"
            className="fixed top-4 right-4 z-50 bg-popover/85 backdrop-blur-sm"
          />
        }
      >
        <SlidersHorizontal />
      </SheetTrigger>

      <SheetContent
        overlay={false}
        side="right"
        className="w-[340px] gap-0 overflow-y-auto"
      >
        <SheetHeader className="border-b">
          <SheetTitle>Tuning panel</SheetTitle>
          <SheetDescription>
            Adjust the feel live — changes apply instantly, no reload.
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-6 p-4">
          {tunables.map((group) => (
            <section key={group.group} className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {group.group}
              </h3>
              {group.items.map((item) => (
                <Knob key={item.key} item={item} config={config} commit={commit} />
              ))}
            </section>
          ))}

          <Button variant="outline" size="sm" onClick={resetAll} className="self-start">
            <RotateCcw />
            Reset to defaults
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

interface KnobProps {
  item: Tunable;
  config: Config;
  commit: (key: keyof Config, value: number | boolean | string) => void;
}

function Knob({ item, config, commit }: KnobProps) {
  if (item.kind === "switch") {
    const checked = config[item.key] as boolean;
    return (
      <div className="flex items-center justify-between">
        <Label htmlFor={`knob-${item.key}`} className="font-normal">
          {item.label}
        </Label>
        <Switch
          id={`knob-${item.key}`}
          checked={checked}
          onCheckedChange={(value) => commit(item.key, value)}
        />
      </div>
    );
  }

  if (item.kind === "select") {
    const current = config[item.key] as string;
    return (
      <div className="flex flex-col gap-1.5">
        <Label className="font-normal">{item.label}</Label>
        <div className="flex gap-1">
          {item.options.map((opt) => (
            <Button
              key={opt.value}
              size="sm"
              variant={current === opt.value ? "default" : "outline"}
              className="flex-1"
              onClick={() => commit(item.key, opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>
    );
  }

  // slider
  const value = config[item.key] as number;
  const dp = item.precision ?? decimals(item.step);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <Label className="font-normal">{item.label}</Label>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {value.toFixed(dp)}
          {item.unit ? ` ${item.unit}` : ""}
        </span>
      </div>
      <Slider
        value={[value]}
        min={item.min}
        max={item.max}
        step={item.step}
        onValueChange={(v) => commit(item.key, Array.isArray(v) ? v[0] : v)}
      />
      {item.hint ? (
        <p className="text-[11px] leading-snug text-muted-foreground">{item.hint}</p>
      ) : null}
    </div>
  );
}
