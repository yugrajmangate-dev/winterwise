import { useState } from 'react';
import AnswerCard from './components/AnswerCard';
import MapView from './components/MapView';
import StartChart from './components/StartChart';
import TripForm from './components/TripForm';
import { planTrip, type PlanResponse, type Spot } from './lib/api';

export default function App() {
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (from: Spot, to: Spot, start: Date) => {
    setBusy(true);
    setError(null);
    try {
      const p = await planTrip(from, to, start);
      setPlan(p);
      setSelected(Math.max(0, p.result.options.findIndex((o) => o.startS === p.result.best.startS)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const option = plan?.result.options[selected] ?? plan?.result.best ?? null;

  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="w-full shrink-0 space-y-5 overflow-y-auto p-5 md:w-[440px]">
        <header>
          <h1 className="text-2xl font-extrabold tracking-tight">WinterWise</h1>
          <p className="text-slate-600">When should we leave? The start time with the least fog on your highway drive.</p>
        </header>

        <TripForm busy={busy} onSubmit={run} />

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        {plan && option && (
          <>
            <AnswerCard plan={plan} selected={option} />
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <StartChart
                options={plan.result.options}
                selected={selected}
                bestStartS={plan.result.best.startS}
                plannedStartS={plan.result.planned.startS}
                onSelect={setSelected}
              />
            </section>
            <p className="text-xs leading-relaxed text-slate-500">
              Fog risk comes from forecast humidity, temperature, dew point and wind along the route, checked against live airport
              reports. It is a guide, not a guarantee: fog can form faster than any forecast. Forecast data: Open-Meteo. Airport
              reports: aviationweather.gov. Route: OSRM. Map © OpenStreetMap contributors, OpenFreeMap.
            </p>
          </>
        )}
      </aside>
      <main className="relative h-[55vh] flex-1 md:h-full">
        <MapView plan={plan} levels={option?.levels ?? null} />
      </main>
    </div>
  );
}
