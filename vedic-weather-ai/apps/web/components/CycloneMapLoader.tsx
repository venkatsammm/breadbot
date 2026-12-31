"use client";

import dynamic from "next/dynamic";

export const CycloneMapLoader = dynamic(() => import("./CycloneMap").then((mod) => mod.CycloneMap), {
  ssr: false,
  loading: () => <div className="panel h-[360px] p-6 text-[var(--muted)]">Loading cyclone map…</div>,
});
