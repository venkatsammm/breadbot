"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox, Loading } from "@/components/Status";

type AlertsPayload = {
  location: { name: string; country: string };
  alerts: Array<{ source: string; event: string; severity: string; headline: string; issue_time: string; area: string }>;
  official_links: Array<{ name: string; url: string }>;
  disclaimer: string;
  missing_feed?: boolean;
  source?: { provider: string } | null;
};

export default function AlertsPage() {
  const { locationId, location } = useLocationState();
  const [data, setData] = useState<AlertsPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    apiGet<AlertsPayload>(`/v1/weather/alerts?location_id=${locationId}`)
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, [locationId]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Loading official alert posture…" />;

  return (
    <div className="grid gap-5">
      <div>
        <span className="badge badge-alert">Official agencies only</span>
        <h2 className="mt-2 text-3xl font-semibold">Alerts · {data.location.name || location?.name}</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">{data.disclaimer}</p>
      </div>
      <div className="panel p-5">
        <h3 className="font-medium">Official sources</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {data.official_links.map((link) => (
            <a key={link.name} href={link.url} target="_blank" rel="noreferrer" className="badge badge-alert">
              {link.name}
            </a>
          ))}
        </div>
        {data.missing_feed ? (
          <p className="mt-4 text-sm text-[var(--muted)]">
            No machine-readable official feed is attached for {data.location.country}. Use the agency links above.
          </p>
        ) : null}
      </div>
      <div className="panel p-5">
        <h3 className="font-medium">Active official alerts</h3>
        {data.alerts.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">No official alerts were returned for this location.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {data.alerts.map((alert) => (
              <li key={`${alert.event}-${alert.issue_time}`} className="rounded-lg bg-[#10243a] p-3 text-sm">
                <div className="font-medium">{alert.event} · {alert.severity}</div>
                <div className="mt-1 text-[var(--muted)]">{alert.headline}</div>
                <div className="mt-1 text-xs text-[var(--muted)]">{alert.source} · {alert.area} · {alert.issue_time}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
