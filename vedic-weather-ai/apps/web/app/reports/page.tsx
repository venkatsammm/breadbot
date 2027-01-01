"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox } from "@/components/Status";

type Report = {
  report_id: string;
  report_type: string;
  created_at: string;
  content: { title: string; summary: string; disclaimer: string };
  source_references: string[];
};

const TYPES = [
  { id: "combined", label: "Combined astro and modern" },
  { id: "daily_weather", label: "Daily weather" },
  { id: "panchanga", label: "Panchanga" },
  { id: "cyclone", label: "Cyclone" },
  { id: "research", label: "Research" },
];

export default function ReportsPage() {
  const { locationId, location, selectedUtc } = useLocationState();
  const [reports, setReports] = useState<Report[]>([]);
  const [reportType, setReportType] = useState("combined");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function refresh() {
    apiGet<{ reports: Report[] }>("/v1/ai/reports")
      .then((data) => setReports(data.reports))
      .catch((err: Error) => setError(err.message));
  }

  useEffect(() => {
    refresh();
  }, []);

  async function generate() {
    setBusy(true);
    setError("");
    try {
      await apiPost("/v1/ai/report", { report_type: reportType, location_id: locationId, datetime: selectedUtc });
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Report generation failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5">
      <div>
        <h2 className="text-3xl font-semibold">Research reports</h2>
        <p className="mt-2 max-w-3xl text-sm text-[var(--muted)]">
          Reports combine calculated astronomy with meteorological observations for {location?.name}. They are not official forecast bulletins.
        </p>
      </div>
      <div className="panel flex flex-col gap-3 p-5 md:flex-row md:items-end">
        <label className="text-sm">
          Report type
          <select
            value={reportType}
            onChange={(event) => setReportType(event.target.value)}
            className="mt-1 block rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2"
          >
            {TYPES.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <button
          onClick={generate}
          disabled={busy}
          className="rounded-lg bg-[var(--weather)] px-4 py-2 font-medium text-[#06201f] disabled:opacity-60"
        >
          {busy ? "Generating…" : "Generate report"}
        </button>
      </div>
      {error ? <ErrorBox message={error} /> : null}
      <div className="panel p-5">
        <h3 className="font-medium">What this release measures</h3>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--muted)]">
          <li>Astronomy Engine positions, with tropical longitudes checked against NASA/JPL Horizons for the Sun and Moon.</li>
          <li>Lahiri and other configurable ayanamsha values, stored separately from raw tropical longitudes.</li>
          <li>Panchanga variables: tithi, vara, nakshatra, pada, yoga, and karana.</li>
          <li>Historical rainfall from Open-Meteo or NASA POWER, with source metadata on every response.</li>
          <li>Chronological A/B/C/D experiments. Combined models are reported even when they fail to beat weather-only baselines.</li>
          <li>Cyclone catalogs from GDACS and NOAA NHC, plus NASA GIBS satellite imagery.</li>
        </ul>
      </div>
      <div className="grid gap-4">
        {reports.map((report) => (
          <div key={report.report_id} className="panel p-5">
            <div className="font-mono text-xs text-[var(--muted)]">{report.report_id} · {report.created_at}</div>
            <h3 className="mt-2 font-medium">{report.content.title}</h3>
            <p className="mt-2 text-sm leading-6">{report.content.summary}</p>
            <p className="mt-3 text-sm text-[var(--muted)]">{report.content.disclaimer}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
