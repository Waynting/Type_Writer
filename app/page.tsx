"use client";

/* The typewriter touches window / AudioContext / MediaPipe, so it must never
   render on the server. A client component can use dynamic({ ssr:false });
   a server component cannot — hence this page is 'use client' (spec §3 rule 2). */

import dynamic from "next/dynamic";

const Typewriter = dynamic(() => import("@/components/typewriter"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-dvh items-center justify-center bg-[#efe7d4] font-mono text-sm text-[#6b5a40]">
      loading typewriter…
    </div>
  ),
});

export default function Home() {
  return <Typewriter />;
}
