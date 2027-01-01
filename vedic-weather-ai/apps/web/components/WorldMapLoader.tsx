"use client";

import dynamic from "next/dynamic";

export const WorldMapLoader = dynamic(() => import("./WorldMap").then((mod) => mod.WorldMap), {
  ssr: false,
  loading: () => <div className="panel h-[360px] p-6 text-[var(--muted)]">Loading map…</div>,
});
