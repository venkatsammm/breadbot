"use client";

import { useEffect, useState } from "react";
import { apiPost } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { UnifiedInsightCard } from "@/components/UnifiedInsightCard";
import { ErrorBox, Loading } from "@/components/Status";

export function PredictionLoader() {
  const { locationId, selectedUtc } = useLocationState();
  const [summary, setSummary] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setSummary("");
    setError("");
    apiPost<{ prediction: { summary: string } }>(
      `/v1/predictions/run?location_id=${locationId}&datetime=${encodeURIComponent(selectedUtc)}`,
      {},
    )
      .then((payload) => setSummary(payload.prediction.summary))
      .catch((err: Error) => setError(err.message));
  }, [locationId, selectedUtc]);

  if (error) return <ErrorBox message={error} />;
  if (!summary) return <Loading label="Calculating prediction…" />;
  return <UnifiedInsightCard insight={{ prediction: summary }} />;
}
