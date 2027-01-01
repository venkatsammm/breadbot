"use client";

type Insight = {
  prediction: string;
};

export function UnifiedInsightCard({ insight }: { insight: Insight }) {
  return (
    <section className="panel p-5" aria-label="Prediction">
      <h3 className="font-medium">Prediction</h3>
      <p className="mt-3 text-lg leading-7">{insight.prediction}</p>
    </section>
  );
}
