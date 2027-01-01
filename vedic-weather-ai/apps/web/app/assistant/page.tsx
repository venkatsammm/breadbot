"use client";

import { FormEvent, useState } from "react";
import { apiPost } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox } from "@/components/Status";

type ChatResult = {
  intent: string;
  answer: string;
  issued_at_utc: string;
  sources: string[];
  guardrails: string[];
  location: { name: string };
};

const SUGGESTIONS = [
  "Why is rain expected, and what Vedic factors are present?",
  "Give the combined astro and modern weather briefing",
  "What is the weather in this location?",
  "What is today's nakshatra and tithi?",
  "Are there any recent cyclones?",
  "Where do official alerts come from?",
];

export default function AssistantPage() {
  const { locationId, location, selectedUtc } = useLocationState();
  const [question, setQuestion] = useState(SUGGESTIONS[0]);
  const [result, setResult] = useState<ChatResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await apiPost<ChatResult>("/v1/ai/chat", { question, location_id: locationId, datetime: selectedUtc });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assistant request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5">
      <div>
        <span className="badge badge-astro">Calculated answers only</span>
        <h2 className="mt-2 text-3xl font-semibold">AI assistant · {location?.name}</h2>
        <p className="mt-2 max-w-3xl text-sm text-[var(--muted)]">
          The assistant routes a question to the weather, astronomy, cyclone, alert, or research engines.
          It does not invent planetary positions or weather observations.
        </p>
      </div>
      <form onSubmit={ask} className="panel grid gap-3 p-5">
        <textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          rows={3}
          className="w-full rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2 text-sm"
        />
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setQuestion(item)}
              className="rounded-lg bg-[#10243a] px-3 py-2 text-xs text-[var(--muted)]"
            >
              {item}
            </button>
          ))}
        </div>
        <button
          type="submit"
          disabled={busy}
          className="w-fit rounded-lg bg-[var(--weather)] px-4 py-2 font-medium text-[#06201f] disabled:opacity-60"
        >
          {busy ? "Analyzing…" : "Ask"}
        </button>
      </form>
      {error ? <ErrorBox message={error} /> : null}
      {result ? (
        <div className="grid gap-4">
          <div className="panel p-5">
            <div className="text-xs uppercase tracking-wide text-[var(--muted)]">
              {result.intent} · {result.location.name} · {result.issued_at_utc}
            </div>
            <p className="mt-3 text-lg leading-7">{result.answer}</p>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="panel p-5">
              <h3 className="font-medium">Sources</h3>
              <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
                {result.sources.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
            <div className="panel p-5">
              <h3 className="font-medium">Guardrails</h3>
              <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
                {result.guardrails.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
