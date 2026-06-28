"use client";

/* =====================================================================
   components/camera-banner.tsx
   Non-blocking shadcn Alert for the camera lifecycle (spec §3, §6).
   Graceful degradation: on permission-denied / load failure we tell the
   user Enter still works — typing is never blocked.
   ===================================================================== */

import { CameraOff, Loader2 } from "lucide-react";

import type { CamStatus } from "@/lib/gestures";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface CameraBannerProps {
  status: CamStatus;
}

export function CameraBanner({ status }: CameraBannerProps) {
  if (status !== "loading" && status !== "denied") return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-14 z-50 flex justify-center px-4">
      <Alert
        variant={status === "denied" ? "destructive" : "default"}
        className="w-auto max-w-md bg-popover/95 shadow-lg backdrop-blur-sm"
      >
        {status === "denied" ? (
          <CameraOff />
        ) : (
          <Loader2 className="animate-spin" />
        )}
        <AlertTitle>
          {status === "denied" ? "Camera unavailable" : "Starting camera…"}
        </AlertTitle>
        <AlertDescription>
          {status === "denied"
            ? "Press Enter for carriage return. Typing still works."
            : "Allow webcam access to wave for a carriage return."}
        </AlertDescription>
      </Alert>
    </div>
  );
}
