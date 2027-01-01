"use client";

export function UnifiedInsightCard({ insight }: { insight: { prediction: string } }) {
  return (
    <section className="panel p-4" aria-label="Prediction">
      <div className="card-title">
        <span>Today&apos;s weather</span>
      </div>
      <p className="mt-4 text-lg font-semibold leading-7">{insight.prediction}</p>
    </section>
  );
}
