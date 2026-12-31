export default function ReportsPage() {
  return (
    <div className="grid gap-5">
      <div>
        <h2 className="text-3xl font-semibold">Research reports</h2>
        <p className="mt-2 max-w-3xl text-sm text-[var(--muted)]">
          Milestone 1 publishes methodology and experiment outputs. Later milestones add automated weekly and monsoon reports.
        </p>
      </div>
      <div className="panel p-5">
        <h3 className="font-medium">What this release measures</h3>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--muted)]">
          <li>Swiss Ephemeris positions, validated against NASA/JPL Horizons for the Sun and Moon.</li>
          <li>Lahiri and other configurable ayanamsha values, stored separately from raw tropical longitudes.</li>
          <li>Panchanga variables: tithi, vara, nakshatra, pada, yoga, and karana.</li>
          <li>Historical rainfall from Open-Meteo or NASA POWER, with source metadata on every response.</li>
          <li>Chronological A/B/C/D experiments. Combined models are reported even when they fail to beat weather-only baselines.</li>
        </ul>
      </div>
      <div className="panel p-5">
        <h3 className="font-medium">Safety rules</h3>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--muted)]">
          <li>No language model invents planetary positions or weather observations.</li>
          <li>Astrological hypotheses are never presented as proven meteorological mechanisms.</li>
          <li>The experimental engine never issues an emergency warning.</li>
          <li>India users are directed to IMD and SACHET for official alerts.</li>
        </ul>
      </div>
    </div>
  );
}
