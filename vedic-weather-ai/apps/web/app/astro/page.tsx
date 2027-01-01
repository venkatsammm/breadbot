"use client";

import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiGet, apiPost } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox, Loading } from "@/components/Status";

type AstroPayload = {
  positions: {
    timestamp_utc: string;
    ayanamsha: string;
    ayanamsha_degrees: number;
    engine: { name: string; version: string };
    raw_positions: Array<{
      graha: string;
      longitude: number;
      tropical_longitude: number;
      sidereal_longitude: number;
      latitude: number;
      speed_deg_per_day: number;
      declination: number | null;
      sign: string;
      motion: string;
    }>;
  };
  panchanga: {
    tithi: { name: string; index: number };
    nakshatra: { name: string; pada: number };
    yoga: { name: string };
    karana: { name: string };
    vara: { name: string; method: string };
  };
  conjunctions: Array<{ bodies: string[]; angular_separation_deg: number }>;
  rule_matches: Array<{ rule_id: string; interpretation: string }>;
};

export default function AstroPage() {
  const { location } = useLocationState();
  const [data, setData] = useState<AstroPayload | null>(null);
  const [transits, setTransits] = useState<{ samples: Array<{ timestamp_utc: string; longitude: number; sign: string }>; ingresses: Array<{ timestamp_utc: string; from_sign: string; to_sign: string }> } | null>(null);
  const [error, setError] = useState("");
  const [ayanamsha, setAyanamsha] = useState("lahiri");

  useEffect(() => {
    if (!location) return;
    setData(null);
    apiPost<AstroPayload>("/v1/astro/calculate", {
      datetime: new Date().toISOString(),
      latitude: location.latitude,
      longitude: location.longitude,
      ayanamsha,
      zodiac: "sidereal",
    })
      .then(setData)
      .catch((err: Error) => setError(err.message));
    apiGet<{ samples: Array<{ timestamp_utc: string; longitude: number; sign: string }>; ingresses: Array<{ timestamp_utc: string; from_sign: string; to_sign: string }> }>(
      `/v1/astro/transits?datetime=${encodeURIComponent(new Date().toISOString())}&days=14&graha=Moon&ayanamsha=${ayanamsha}`,
    )
      .then(setTransits)
      .catch(() => setTransits(null));
  }, [location, ayanamsha]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading label="Calculating planetary positions…" />;

  return (
    <div className="grid gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="badge badge-astro">Deterministic astronomy</span>
          <h2 className="mt-2 text-3xl font-semibold">Astro engine</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {data.positions.engine.name} {data.positions.engine.version}. Raw tropical longitudes are stored separately from sidereal conversion.
          </p>
        </div>
        <select
          value={ayanamsha}
          onChange={(event) => setAyanamsha(event.target.value)}
          className="rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2 text-sm"
        >
          <option value="lahiri">Lahiri</option>
          <option value="raman">Raman</option>
          <option value="krishnamurti">Krishnamurti</option>
        </select>
      </div>
      <div className="grid gap-4 md:grid-cols-5">
        {[
          ["Ayanamsha", `${data.positions.ayanamsha} ${data.positions.ayanamsha_degrees}°`],
          ["Tithi", data.panchanga.tithi.name],
          ["Nakshatra", `${data.panchanga.nakshatra.name} / ${data.panchanga.nakshatra.pada}`],
          ["Yoga", data.panchanga.yoga.name],
          ["Vara", `${data.panchanga.vara.name}`],
        ].map(([label, value]) => (
          <div key={label} className="panel p-4">
            <div className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</div>
            <div className="mt-2 font-medium">{value}</div>
          </div>
        ))}
      </div>
      <div className="panel overflow-x-auto p-4">
        <h3 className="mb-3 font-medium">Graha positions · {data.positions.timestamp_utc}</h3>
        <table className="w-full text-left text-sm">
          <thead className="text-[var(--muted)]">
            <tr>
              <th className="py-2">Graha</th>
              <th>Sidereal</th>
              <th>Tropical</th>
              <th>Latitude</th>
              <th>Speed</th>
              <th>Declination</th>
              <th>Sign</th>
              <th>Motion</th>
            </tr>
          </thead>
          <tbody>
            {data.positions.raw_positions.map((body) => (
              <tr key={body.graha} className="border-t border-[var(--line)]">
                <td className="py-2">{body.graha}</td>
                <td>{body.sidereal_longitude.toFixed(3)}°</td>
                <td>{body.tropical_longitude.toFixed(3)}°</td>
                <td>{body.latitude.toFixed(3)}°</td>
                <td>{body.speed_deg_per_day.toFixed(3)}</td>
                <td>{body.declination == null ? "—" : `${body.declination.toFixed(3)}°`}</td>
                <td>{body.sign}</td>
                <td>{body.motion}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="panel p-5">
          <h3 className="font-medium">Conjunction candidates</h3>
          {data.conjunctions.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--muted)]">No pair is inside the configured 8° research orb.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {data.conjunctions.map((item) => (
                <li key={item.bodies.join("-")}>
                  {item.bodies.join(" · ")} · {item.angular_separation_deg}°
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="panel p-5">
          <h3 className="font-medium">Moon transit, next 14 days</h3>
          {transits ? (
            <>
              <div className="mt-3 h-48">
                <ResponsiveContainer>
                  <LineChart data={transits.samples.map((item) => ({ day: item.timestamp_utc.slice(5, 10), longitude: item.longitude }))}>
                    <CartesianGrid stroke="#24415f" />
                    <XAxis dataKey="day" stroke="#93a8c0" />
                    <YAxis stroke="#93a8c0" />
                    <Tooltip />
                    <Line type="monotone" dataKey="longitude" stroke="#e0a14a" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-3 space-y-1 text-sm text-[var(--muted)]">
                {transits.ingresses.map((item) => (
                  <li key={item.timestamp_utc}>{item.timestamp_utc.slice(0, 10)} · {item.from_sign} → {item.to_sign}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-2 text-sm text-[var(--muted)]">Transit samples are calculated from the astronomy engine.</p>
          )}
        </div>
      </div>
      <div className="panel p-5">
        <h3 className="font-medium">Rule matches</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">Matches are hypotheses for later statistical testing.</p>
        <ul className="mt-3 space-y-2 text-sm">
          {data.rule_matches.map((rule) => (
            <li key={rule.rule_id} className="rounded-lg bg-[#10243a] p-3">
              <div className="font-mono text-xs text-[var(--astro)]">{rule.rule_id}</div>
              <div className="mt-1">{rule.interpretation}</div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
