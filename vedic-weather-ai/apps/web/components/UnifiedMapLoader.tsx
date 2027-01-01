"use client";

import dynamic from "next/dynamic";

export const UnifiedMapLoader = dynamic(() => import("./UnifiedMap").then((mod) => mod.UnifiedMap), {
  ssr: false,
  loading: () => <div className="panel h-[420px] p-6 text-[var(--muted)]">Loading shared map…</div>,
});
