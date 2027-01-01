"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/api";
import { useLocationState } from "@/components/LocationContext";
import { ErrorBox, Loading } from "@/components/Status";

type Settings = {
  ayanamsha: string;
  default_location: string;
  sources: Array<{ id: string; provider: string; dataset: string; coverage: string; license: string }>;
};

type Session = {
  access_token: string;
  user: { email: string; role: string };
};

export default function SettingsPage() {
  const { locations, setLocationId } = useLocationState();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [authMessage, setAuthMessage] = useState("");

  useEffect(() => {
    apiGet<Settings>("/v1/settings")
      .then(setSettings)
      .catch((err: Error) => setError(err.message));
    const stored = window.localStorage.getItem("vwa_session");
    if (stored) setSession(JSON.parse(stored) as Session);
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    try {
      const next = await apiPost<Settings>("/v1/settings", {
        ayanamsha: settings.ayanamsha,
        default_location: settings.default_location,
      });
      setSettings(next);
      setLocationId(next.default_location);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings");
    }
  }

  async function authenticate(mode: "login" | "register") {
    setAuthMessage("");
    try {
      if (mode === "register") {
        await apiPost("/v1/auth/register", { email, password });
      }
      const next = await apiPost<Session>("/v1/auth/login", { email, password });
      window.localStorage.setItem("vwa_session", JSON.stringify(next));
      setSession(next);
      setAuthMessage(`Signed in as ${next.user.email}`);
    } catch (err) {
      setAuthMessage(err instanceof Error ? err.message : "Authentication failed");
    }
  }

  if (error) return <ErrorBox message={error} />;
  if (!settings) return <Loading label="Loading workstation settings…" />;

  return (
    <div className="grid gap-5">
      <div>
        <h2 className="text-3xl font-semibold">Settings</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Defaults apply to this workstation. Source licenses remain those of the original providers.
        </p>
      </div>
      <form onSubmit={save} className="panel grid gap-4 p-5 md:grid-cols-3">
        <label className="text-sm">
          Ayanamsha
          <select
            value={settings.ayanamsha}
            onChange={(event) => setSettings({ ...settings, ayanamsha: event.target.value })}
            className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2"
          >
            <option value="lahiri">Lahiri</option>
            <option value="raman">Raman</option>
            <option value="krishnamurti">Krishnamurti</option>
          </select>
        </label>
        <label className="text-sm">
          Default location
          <select
            value={settings.default_location}
            onChange={(event) => setSettings({ ...settings, default_location: event.target.value })}
            className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2"
          >
            {locations.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}, {item.country}
              </option>
            ))}
          </select>
        </label>
        <button className="self-end rounded-lg bg-[var(--weather)] px-4 py-2 font-medium text-[#06201f]">Save defaults</button>
      </form>
      <div className="panel grid gap-3 p-5">
        <h3 className="font-medium">Researcher account</h3>
        <p className="text-sm text-[var(--muted)]">Local accounts are stored on this workstation. Passwords are hashed.</p>
        {session ? (
          <p className="text-sm">Signed in as {session.user.email} · {session.user.role}</p>
        ) : null}
        <div className="grid gap-3 md:grid-cols-3">
          <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" className="rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2 text-sm" />
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password, 8+ characters" className="rounded-lg border border-[var(--line)] bg-[#0e1b2d] px-3 py-2 text-sm" />
          <div className="flex gap-2">
            <button type="button" onClick={() => authenticate("register")} className="rounded-lg bg-[#17304c] px-3 py-2 text-sm">Register</button>
            <button type="button" onClick={() => authenticate("login")} className="rounded-lg bg-[var(--weather)] px-3 py-2 text-sm text-[#06201f]">Sign in</button>
          </div>
        </div>
        {authMessage ? <p className="text-sm text-[var(--muted)]">{authMessage}</p> : null}
      </div>
      <div className="panel overflow-x-auto p-4">
        <h3 className="mb-3 font-medium">Data sources</h3>
        <table className="w-full text-left text-sm">
          <thead className="text-[var(--muted)]">
            <tr>
              <th className="py-2">Provider</th>
              <th>Dataset</th>
              <th>Coverage</th>
              <th>License</th>
            </tr>
          </thead>
          <tbody>
            {settings.sources.map((source) => (
              <tr key={source.id} className="border-t border-[var(--line)]">
                <td className="py-2">{source.provider}</td>
                <td>{source.dataset}</td>
                <td>{source.coverage}</td>
                <td>{source.license}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
