import { useEffect, useState } from 'react';
import AlongTheWay from './components/AlongTheWay';
import AnswerCard from './components/AnswerCard';
import MapView from './components/MapView';
import StartChart from './components/StartChart';
import ReminderCard from './components/ReminderCard';
import TripForm from './components/TripForm';
import { getTrip, planTrip, type PlanResponse, type PublicTrip, type Spot } from './lib/api';

export default function App() {
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [trip, setTrip] = useState<PublicTrip | null>(null);

  const show = (p: PlanResponse) => {
    setPlan(p);
    setSelected(Math.max(0, p.result.options.findIndex((o) => o.startS === p.result.best.startS)));
  };

  const run = async (from: Spot, to: Spot, start: Date, keepTrip = false) => {
    setBusy(true);
    setError(null);
    if (!keepTrip) {
      setTrip(null);
      window.history.replaceState(null, '', window.location.pathname);
    }
    try {
      show(await planTrip(from, to, start));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  // Open a saved trip from a reminder email link: ?trip=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('trip');
    if (!id) return;
    getTrip(id)
      .then(({ trip: t }) => {
        setTrip(t);
        return run(t.from, t.to, new Date(t.plannedStartS * 1000), true);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not open the saved trip.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const option = plan?.result.options[selected] ?? plan?.result.best ?? null;

  return (
    <div className="flex min-h-full flex-col md:h-full md:flex-row">
      <aside className="w-full shrink-0 space-y-5 p-5 md:w-[440px] md:overflow-y-auto">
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
            <AnswerCard plan={plan} selected={option} tripId={trip?.id} />
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <StartChart
                options={plan.result.options}
                selected={selected}
                bestStartS={plan.result.best.startS}
                plannedStartS={plan.result.planned.startS}
                onSelect={setSelected}
              />
            </section>
            <AlongTheWay plan={plan} option={option} />
            <ReminderCard
              plan={plan}
              trip={trip}
              onSaved={setTrip}
              onRechecked={(t, p) => {
                setTrip(t);
                show(p);
              }}
            />
            <p className="text-xs leading-relaxed text-slate-500">
              Fog risk comes from forecast humidity, temperature, dew point and wind along the route, checked against live airport
              reports. It is a guide, not a guarantee: fog can form faster than any forecast. Forecast data: Open-Meteo. Airport
              reports: aviationweather.gov. Route: {plan?.route.source ?? "Amazon Location Service or OSRM"}. Map © OpenStreetMap contributors, OpenFreeMap.
            </p>
          </>
        )}
      </aside>
      <main className="relative order-first h-[45vh] shrink-0 md:order-none md:h-full md:flex-1">
        <MapView plan={plan} levels={option?.levels ?? null} />
      </main>
    </div>
  );
}
