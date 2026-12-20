import { useCallback, useEffect, useMemo, useState } from 'react';
import Alternatives from './components/Alternatives';
import DriveMode from './components/DriveMode';
import RoadReports from './components/RoadReports';
import LocationPrompt from './components/LocationPrompt';
import RouteReportsBanner from './components/RouteReportsBanner';
import NearAlertCard from './components/NearAlertCard';
import { nearFromUrl } from './lib/alerts';
import { locateOnce, locationPermission } from './lib/position';
import AirportVisibilityView from './components/AirportVisibilityView';
import AlongTheWay from './components/AlongTheWay';
import AnswerCard from './components/AnswerCard';
import ChangeTracker from './components/ChangeTracker';
import FogTimeline from './components/FogTimeline';
import Journeys from './components/Journeys';
import SafetyCenter from './components/SafetyCenter';
import {
  IconArrowRight,
  IconBookmark,
  IconDroplet,
  IconMap,
  IconMenu,
  IconPlane,
  IconRoute,
  IconThermo,
  IconTrash,
  IconWind,
  LogoMark,
} from './components/Icons';
import MapView from './components/MapView';
import ReminderCard from './components/ReminderCard';
import SettingsView from './components/SettingsView';
import Sidebar, { NAV_ITEMS, type NavSection } from './components/Sidebar';
import StartChart from './components/StartChart';
import TripForm from './components/TripForm';
import { getTrip, listReports, planTrip, type PlanResponse, type PublicTrip, type Report, type Spot } from './lib/api';
import type { Fix } from './lib/position';
import TripChat from './components/TripChat';
import { dayIst, hoursMinutes, timeIst } from './lib/format';
import { checkFromPlan } from './lib/journeys';
import {
  clearRecentRoutes,
  clearSavedTrips,
  loadRecentRoutes,
  recordRouteCheck,
  removeRecentRoute,
  type RouteCheck,
  loadSavedTrips,
  loadSettings,
  recordSavedTrip,
  removeSavedTrip,
  saveSettings,
  type Lang,
  type SavedTripEntry,
  type UserSettings,
} from './lib/storage';

function hourAtOffset(stop: PlanResponse['alongTheWay'][number], startS: number) {
  const t = startS + stop.offsetS;
  let best: (typeof stop.hours)[number] | null = null;
  for (const h of stop.hours) if (!best || Math.abs(h.t - t) < Math.abs(best.t - t)) best = h;
  return best;
}

export default function App() {
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [section, setSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [trip, setTrip] = useState<PublicTrip | null>(null);
  const [savedTrips, setSavedTrips] = useState<SavedTripEntry[]>(() => loadSavedTrips());
  const [syncedTrip, setSyncedTrip] = useState<{ from: Spot; to: Spot; plannedStartS: number } | null>(null);
  const [recent, setRecent] = useState<RouteCheck[]>(() => loadRecentRoutes());
  const [reports, setReports] = useState<Report[]>([]);
  const [me, setMe] = useState<Fix | null>(null);
  const onPosition = useCallback((f: Fix | null) => setMe(f), []);
  /** Where the user is, once they have allowed location (never asked again after that). */
  const [here, setHere] = useState<Fix | null>(null);
  const [askLocation, setAskLocation] = useState(false);
  /** A shared alert link: ?near=lat,lon */
  const [near] = useState(() => nearFromUrl());

  const useMyLocation = useCallback(() => {
    setAskLocation(false);
    locateOnce()
      .then(setHere)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (near) setSection('map');
    void locationPermission().then((state) => {
      if (state === 'granted') useMyLocation();
      else if (state !== 'denied' && localStorage.getItem('winterwise.locationAsked') !== '1') setAskLocation(true);
    });
  }, [near, useMyLocation]);

  // Drivers' reports around the planned route, or around a shared alert / the user, refreshed every 2 minutes.
  useEffect(() => {
    const centre = near ?? here;
    if (!plan && !centre) {
      setReports([]);
      return;
    }
    const lats = plan ? plan.points.map((p) => p.lat) : [centre!.lat];
    const lons = plan ? plan.points.map((p) => p.lon) : [centre!.lon];
    const pad = plan ? 0.2 : 0.6;
    const box = {
      minLat: Math.min(...lats) - pad,
      maxLat: Math.max(...lats) + pad,
      minLon: Math.min(...lons) - pad,
      maxLon: Math.max(...lons) + pad,
    };
    let live = true;
    const load = () =>
      listReports(box)
        .then((r) => live && setReports(r))
        .catch(() => live && setReports([]));
    load();
    const id = window.setInterval(load, 120000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
    // Only re-centre on the user when there is no plan; small GPS moves should not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, near, plan ? null : here?.lat.toFixed(1), plan ? null : here?.lon.toFixed(1)]);
  const [check, setCheck] = useState<{ current: RouteCheck; previous: RouteCheck | null } | null>(null);
  const [focusAirport, setFocusAirport] = useState<{ station: string; nonce: number } | null>(null);

  const lang = settings.defaultLang;

  const updateSettings = (next: UserSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const setLang = (l: Lang) => updateSettings({ ...settings, defaultLang: l });

  const show = (p: PlanResponse) => {
    setPlan(p);
    // Every form shows the trip whose answer is on screen.
    setSyncedTrip({ from: p.from, to: p.to, plannedStartS: p.result.planned.startS });
    const current = checkFromPlan(p);
    const { previous, list } = recordRouteCheck(current);
    setCheck({ current, previous });
    setRecent(list);
    setSelected(Math.max(0, p.result.options.findIndex((o) => o.startS === p.result.best.startS)));
  };

  const rememberTrip = (t: PublicTrip) => {
    const next = recordSavedTrip({
      id: t.id,
      fromName: t.from.name,
      toName: t.to.name,
      plannedStartS: t.plannedStartS,
      savedAtS: t.createdAtS,
      email: t.email,
    });
    setSavedTrips(next);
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

  const openSavedTrip = (id: string) => {
    setError(null);
    setBusy(true);
    getTrip(id)
      .then(({ trip: t }) => {
        setTrip(t);
        rememberTrip(t);
        setSyncedTrip({ from: t.from, to: t.to, plannedStartS: t.plannedStartS });
        window.history.replaceState(null, '', `?trip=${encodeURIComponent(t.id)}`);
        return run(t.from, t.to, new Date(t.plannedStartS * 1000), true);
      })
      .catch((e) => {
        setBusy(false);
        setError(e instanceof Error ? e.message : 'Could not open the saved trip.');
      });
  };

  // Open a saved trip from a reminder email link: ?trip=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('trip');
    if (!id) return;
    openSavedTrip(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const option = plan?.result.options[selected] ?? plan?.result.best ?? null;

  const foggyAirports = useMemo(
    () => (plan?.airports ?? []).filter((a) => a.fog || (a.visibilityM ?? 99999) < 1000).length,
    [plan],
  );

  // Real summary weather stats computed from alongTheWay at the selected departure time.
  const weatherStats = useMemo(() => {
    if (!plan || !option || plan.alongTheWay.length === 0) return null;
    const hours = plan.alongTheWay
      .map((s) => hourAtOffset(s, option.startS))
      .filter((h): h is NonNullable<typeof h> => h != null);
    if (hours.length === 0) return null;
    const temps = hours.map((h) => h.tempC);
    const humids = hours.map((h) => h.humidity);
    const winds = hours.map((h) => h.windKmh);
    return {
      minTemp: Math.min(...temps),
      maxTemp: Math.max(...temps),
      maxHumidity: Math.max(...humids),
      minWind: Math.min(...winds),
      maxWind: Math.max(...winds),
    };
  }, [plan, option]);

  const activeNav = NAV_ITEMS.find((n) => n.id === section)!;

  const handleSaved = (t: PublicTrip) => {
    setTrip(t);
    rememberTrip(t);
  };

  const handleInspectAirport = (station: string) => {
    setSection('map');
    setFocusAirport({ station, nonce: Date.now() });
  };

  const fogSavedKm = plan
    ? Math.max(0, plan.result.planned.highKm + plan.result.planned.mediumKm - (plan.result.best.highKm + plan.result.best.mediumKm))
    : 0;

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#050b18] text-slate-100">
      <Sidebar
        active={section}
        onSelect={setSection}
        collapsed={settings.sidebarCollapsed}
        onToggleCollapse={() => updateSettings({ ...settings, sidebarCollapsed: !settings.sidebarCollapsed })}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        lang={lang}
        savedCount={savedTrips.length}
        foggyAirports={foggyAirports}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Command Header */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-400/12 bg-[#071021]/85 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded-xl border border-slate-400/15 bg-slate-900/70 p-2 text-slate-200 hover:border-cyan-400/40 md:hidden cursor-pointer"
            >
              <IconMenu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 md:hidden">
              <LogoMark className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight text-white sm:text-lg">
                {activeNav.label[lang]}
              </h1>
              {plan && (
                <p className="hidden truncate text-[11px] text-slate-400 sm:block">
                  <span className="text-cyan-300">{plan.from.name}</span> →{' '}
                  <span className="text-emerald-300">{plan.to.name}</span> ·{' '}
                  {Math.round(plan.route.distanceKm)} km · {dayIst(plan.result.best.startS)}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {plan && foggyAirports > 0 && (
              <button
                type="button"
                onClick={() => setSection('airports')}
                className="hidden items-center gap-1.5 rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-300 ring-1 ring-red-400/35 transition hover:bg-red-500/25 sm:inline-flex cursor-pointer"
              >
                <IconPlane className="h-3.5 w-3.5" />
                {foggyAirports} {lang === 'hi' ? 'एयरपोर्ट पर कोहरा' : foggyAirports === 1 ? 'airport fog' : 'airports fog'}
              </button>
            )}

            {/* Global EN / HI switch */}
            <div className="inline-flex rounded-lg bg-slate-950/80 p-0.5 ring-1 ring-slate-400/15" role="group" aria-label="Language">
              {(['en', 'hi'] as Lang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    lang === l ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {l === 'en' ? 'EN' : 'हिं'}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className={`flex-1 min-h-0 ${section === 'map' ? 'relative overflow-hidden' : 'overflow-y-auto p-4 sm:p-6'}`}>
          {error && (
            <div
              role="alert"
              className={`${section === 'map' ? 'absolute top-16 left-3 right-3 z-30' : 'mb-5'} rounded-xl border border-red-500/35 bg-red-950/80 px-4 py-3 text-sm text-red-200 backdrop-blur-md`}
            >
              {error}
            </div>
          )}

          {/* ───────── OVERVIEW ───────── */}
          {section === 'overview' && (
            <div className="mx-auto max-w-7xl space-y-6">
              {askLocation && (
                <LocationPrompt
                  lang={lang}
                  onAllow={() => {
                    localStorage.setItem('winterwise.locationAsked', '1');
                    useMyLocation();
                  }}
                  onDismiss={() => {
                    localStorage.setItem('winterwise.locationAsked', '1');
                    setAskLocation(false);
                  }}
                />
              )}
              {/* Hero Welcome Banner */}
              <section className="ww-card relative overflow-hidden rounded-2xl p-6">
                <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl" />
                <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="max-w-2xl">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/12 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-300 ring-1 ring-cyan-400/25">
                      {lang === 'hi' ? 'सर्दियों की हाईवे यात्रा सुरक्षा' : 'Winter Highway Fog Intelligence'}
                    </span>
                    <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                      {lang === 'hi' ? 'कब निकलना सबसे सुरक्षित होगा?' : 'When should you leave to avoid fog?'}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      {lang === 'hi'
                        ? 'WinterWise आपके मार्ग के हर हिस्से पर तापमान, ओस बिंदु, नमी, हवा और लाइव एयरपोर्ट METAR रिपोर्ट का विश्लेषण कर सबसे कम कोहरे वाला प्रस्थान समय बताता है।'
                        : 'WinterWise analyzes temperature, dew-point spread, humidity, calm wind, and live airport METAR reports along your route to recommend the lowest-fog departure window.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSection('planner')}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110 cursor-pointer"
                    >
                      <IconRoute className="h-4 w-4" />
                      {lang === 'hi' ? 'रूट प्लान करें' : 'Open Route Planner'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('map')}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-400/20 bg-slate-900/80 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-cyan-400/40 cursor-pointer"
                    >
                      <IconMap className="h-4 w-4 text-cyan-400" />
                      {lang === 'hi' ? 'कोहरा मानचित्र' : 'Full Fog Map'}
                    </button>
                  </div>
                </div>
              </section>

              {/* Top KPI Cards (real data when a route is planned) */}
              {plan && option && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="ww-card rounded-2xl p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {lang === 'hi' ? 'सर्वोत्तम प्रस्थान' : 'Best Departure'}
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold text-cyan-300 tabular-nums sm:text-2xl">
                      {timeIst(plan.result.best.startS)}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {dayIst(plan.result.best.startS)} · ETA {timeIst(plan.result.best.arriveS)}
                    </div>
                  </div>
                  <div className="ww-card rounded-2xl p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {lang === 'hi' ? 'बचाया गया कोहरा' : 'Fog Risk Avoided'}
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold text-emerald-400 tabular-nums sm:text-2xl">
                      {fogSavedKm} km
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {plan.result.best.highKm} km {lang === 'hi' ? 'उच्च जोखिम शेष' : 'high risk remaining'}
                    </div>
                  </div>
                  <div className="ww-card rounded-2xl p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {lang === 'hi' ? 'दूरी और समय' : 'Route Distance'}
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold text-white tabular-nums sm:text-2xl">
                      {Math.round(plan.route.distanceKm)} km
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">{hoursMinutes(plan.route.durationS)}</div>
                  </div>
                  <div className="ww-card rounded-2xl p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {lang === 'hi' ? 'लाइव एयरपोर्ट' : 'Live Airports'}
                    </div>
                    <div className={`mt-1.5 text-xl font-extrabold tabular-nums sm:text-2xl ${foggyAirports > 0 ? 'text-fog-high' : 'text-emerald-400'}`}>
                      {plan.airports.length > 0 ? `${foggyAirports}/${plan.airports.length}` : '—'}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {plan.airports.length > 0
                        ? lang === 'hi'
                          ? 'कोहरा रिपोर्ट करने वाले'
                          : 'reporting fog (<1 km)'
                        : lang === 'hi'
                          ? 'रिपोर्ट अनुपलब्ध'
                          : 'no reports in range'}
                    </div>
                  </div>
                </div>
              )}

              {/* Primary Grid: Route Form + Map */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <div className="space-y-5 xl:col-span-5">
                  <div className="ww-card rounded-2xl p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white">
                        {lang === 'hi' ? 'स्मार्ट रूट विश्लेषण' : 'Quick Route Analysis'}
                      </h3>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">IST</span>
                    </div>
                    <TripForm busy={busy} onSubmit={run} lang={lang} syncedTrip={syncedTrip} myFix={here} />
                  </div>

                  {busy && !plan && (
                    <div className="ww-card rounded-2xl p-5 space-y-3 animate-pulse">
                      <div className="h-4 w-1/3 rounded bg-slate-800" />
                      <div className="h-8 w-2/3 rounded bg-slate-800" />
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <div className="h-20 rounded-xl bg-slate-800/80" />
                        <div className="h-20 rounded-xl bg-slate-800/80" />
                      </div>
                    </div>
                  )}

                  {plan && option && (
                    <AnswerCard
                      plan={plan}
                      selected={option}
                      tripId={trip?.id}
                      lang={lang}
                      onLangChange={setLang}
                      autoExpandSafety={settings.autoExpandSafety}
                    />
                  )}
                  {plan && <RouteReportsBanner plan={plan} reports={reports} lang={lang} />}
                  {plan && check && <ChangeTracker current={check.current} previous={check.previous} lang={lang} />}
                </div>

                <div className="flex flex-col gap-5 xl:col-span-7">
                  <div className="ww-card overflow-hidden rounded-2xl h-[400px] sm:h-[460px] xl:h-[520px] relative">
                    <MapView plan={plan} option={option} focusAirport={focusAirport} lang={lang} reports={reports} me={me ?? here} follow={!!me} focus={near} />
                  </div>

                  {plan && option && (
                    <div className="ww-card rounded-2xl p-5">
                      <StartChart
                        options={plan.result.options}
                        selected={selected}
                        bestStartS={plan.result.best.startS}
                        plannedStartS={plan.result.planned.startS}
                        onSelect={setSelected}
                        lang={lang}
                        compact
                      />
                      <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-400/12 pt-3">
                        <button
                          type="button"
                          onClick={() => setSection('weather')}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
                        >
                          {lang === 'hi' ? 'विस्तृत मौसम तालिका देखें' : 'View town-by-town weather'}
                          <IconArrowRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSection('airports')}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                        >
                          {lang === 'hi' ? 'लाइव एयरपोर्ट रिपोर्ट देखें' : 'Inspect airport METARs'}
                          <IconArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Footer attribution */}
              <p className="text-[11px] leading-relaxed text-slate-500">
                {lang === 'hi'
                  ? 'कोहरा जोखिम पूर्वानुमान नमी, तापमान, ओस बिंदु और हवा पर आधारित है और लाइव एयरपोर्ट रिपोर्ट से जाँचा जाता है। यह एक गाइड है, गारंटी नहीं।'
                  : 'Fog risk comes from forecast humidity, temperature, dew point, and wind along the route, checked against live airport reports. It is a guide, not a guarantee.'}{' '}
                Open-Meteo · aviationweather.gov · Route: {plan?.route.source ?? 'Amazon Location Service or OSRM'} · Map © OpenStreetMap contributors, OpenFreeMap.
              </p>
            </div>
          )}

          {/* ───────── SMART ROUTE PLANNER ───────── */}
          {section === 'planner' && (
            <div className="mx-auto max-w-7xl grid grid-cols-1 gap-5 xl:grid-cols-12">
              <div className="space-y-5 xl:col-span-5">
                <div className="ww-card rounded-2xl p-5">
                  <TripForm busy={busy} onSubmit={run} lang={lang} syncedTrip={syncedTrip} myFix={here} />
                </div>

                {busy && !plan && (
                  <div className="ww-card rounded-2xl p-5 space-y-3 animate-pulse">
                    <div className="h-4 w-1/2 rounded bg-slate-800" />
                    <div className="h-8 w-3/4 rounded bg-slate-800" />
                    <div className="h-24 rounded-xl bg-slate-800/80" />
                  </div>
                )}

                {plan && option && (
                  <>
                    <AnswerCard
                      plan={plan}
                      selected={option}
                      tripId={trip?.id}
                      lang={lang}
                      onLangChange={setLang}
                      autoExpandSafety={settings.autoExpandSafety}
                    />
                    <RouteReportsBanner plan={plan} reports={reports} lang={lang} />
                    {option && <DriveMode plan={plan} option={option} lang={lang} onPosition={onPosition} reports={reports} />}
                    {check && <ChangeTracker current={check.current} previous={check.previous} lang={lang} />}
                    <ReminderCard
                      plan={plan}
                      trip={trip}
                      onSaved={handleSaved}
                      onRechecked={(t, p) => {
                        handleSaved(t);
                        show(p);
                      }}
                      lang={lang}
                    />
                  </>
                )}
              </div>

              <div className="flex flex-col gap-5 xl:col-span-7">
                <div className="ww-card overflow-hidden rounded-2xl h-[420px] sm:h-[480px] xl:h-[520px]">
                  <MapView plan={plan} option={option} focusAirport={focusAirport} lang={lang} reports={reports} me={me ?? here} follow={!!me} focus={near} />
                </div>
                {plan && option && (
                  <div className="ww-card rounded-2xl p-5">
                    <StartChart
                      options={plan.result.options}
                      selected={selected}
                      bestStartS={plan.result.best.startS}
                      plannedStartS={plan.result.planned.startS}
                      onSelect={setSelected}
                      lang={lang}
                    />
                  </div>
                )}
                {plan && option && (
                  <div className="ww-card rounded-2xl p-5">
                    <FogTimeline plan={plan} option={option} lang={lang} compact />
                  </div>
                )}
                {plan && <Alternatives plan={plan} lang={lang} />}
              </div>
            </div>
          )}

          {/* ───────── WEATHER INTELLIGENCE ───────── */}
          {section === 'weather' && (
            <div className="mx-auto max-w-6xl space-y-5">
              {!plan || !option ? (
                <div className="ww-card rounded-2xl p-8 text-center">
                  <h3 className="text-lg font-bold text-white">
                    {lang === 'hi' ? 'मार्ग का मौसम देखने के लिए यात्रा चुनें' : 'Plan a route for Weather Intelligence'}
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-400">
                    {lang === 'hi'
                      ? 'प्रत्येक कस्बे का तापमान, नमी, हवा, कोहरा जोखिम और PM2.5 पूर्वानुमान यहाँ दिखेगा।'
                      : 'View town-by-town temperature, humidity, wind, fog-risk strip, and PM2.5 smog levels synchronized to your chosen departure hour.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection('planner')}
                    className="mt-5 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:brightness-110 cursor-pointer"
                  >
                    {lang === 'hi' ? 'रूट प्लानर खोलें' : 'Open Route Planner'}
                  </button>
                </div>
              ) : (
                <>
                  {weatherStats && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="ww-card rounded-2xl p-4 flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                          <IconThermo className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-slate-400">
                            {lang === 'hi' ? 'तापमान सीमा' : 'Temperature Range'}
                          </div>
                          <div className="text-lg font-extrabold text-white tabular-nums">
                            {weatherStats.minTemp}°C – {weatherStats.maxTemp}°C
                          </div>
                        </div>
                      </div>
                      <div className="ww-card rounded-2xl p-4 flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
                          <IconDroplet className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-slate-400">
                            {lang === 'hi' ? 'अधिकतम नमी' : 'Peak Humidity'}
                          </div>
                          <div className="text-lg font-extrabold text-white tabular-nums">
                            {weatherStats.maxHumidity}%
                          </div>
                        </div>
                      </div>
                      <div className="ww-card rounded-2xl p-4 flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                          <IconWind className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-slate-400">
                            {lang === 'hi' ? 'हवा की गति' : 'Wind Range'}
                          </div>
                          <div className="text-lg font-extrabold text-white tabular-nums">
                            {weatherStats.minWind} – {weatherStats.maxWind} km/h
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="ww-card rounded-2xl p-5">
                    <StartChart
                      options={plan.result.options}
                      selected={selected}
                      bestStartS={plan.result.best.startS}
                      plannedStartS={plan.result.planned.startS}
                      onSelect={setSelected}
                      lang={lang}
                    />
                  </div>

                  <div className="ww-card rounded-2xl p-5">
                    <FogTimeline plan={plan} option={option} lang={lang} />
                  </div>

                  <AlongTheWay plan={plan} option={option} lang={lang} />
                </>
              )}
            </div>
          )}

          {/* ───────── FULL-BLEED FOG RISK MAP ───────── */}
          {section === 'map' && (
            <div className="relative h-full w-full">
              <MapView plan={plan} option={option} focusAirport={focusAirport} lang={lang} reports={reports} me={me ?? here} follow={!!me} focus={near} cooperative={false} />
              {near && !plan && <NearAlertCard near={near} reports={reports} lang={lang} onPlan={() => setSection('planner')} />}
              {plan && option ? (
                <div className="pointer-events-auto absolute bottom-3 right-3 left-3 z-20 mx-auto max-w-md sm:left-auto sm:right-3 sm:w-[360px]">
                  <div className="rounded-2xl bg-[#071021]/90 p-3.5 shadow-2xl ring-1 ring-white/15 backdrop-blur-xl">
                    <StartChart
                      options={plan.result.options}
                      selected={selected}
                      bestStartS={plan.result.best.startS}
                      plannedStartS={plan.result.planned.startS}
                      onSelect={setSelected}
                      lang={lang}
                      compact
                    />
                  </div>
                </div>
              ) : (
                <div className="pointer-events-auto absolute bottom-4 right-4 z-20 max-w-xs rounded-2xl bg-[#071021]/90 p-4 shadow-2xl ring-1 ring-white/15 backdrop-blur-xl">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {lang === 'hi'
                      ? 'कोहरा स्तर, कस्बे और लाइव एयरपोर्ट पिन देखने के लिए पहले एक रूट चुनें।'
                      : 'Plan a route to overlay fog-risk segments, towns, and live airport visibility pins on this map.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection('planner')}
                    className="mt-3 w-full rounded-xl bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110 cursor-pointer"
                  >
                    {lang === 'hi' ? 'रूट प्लानर खोलें' : 'Open Route Planner'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ───────── AIRPORT VISIBILITY ───────── */}
          {section === 'airports' && (
            <div className="mx-auto max-w-6xl">
              <AirportVisibilityView
                plan={plan}
                lang={lang}
                onInspectAirport={handleInspectAirport}
                onGoPlanner={() => setSection('planner')}
              />
            </div>
          )}

          {/* ───────── TRAVEL SAFETY CENTER ───────── */}
          {section === 'safety' && (
            <div className="mx-auto max-w-5xl">
              <SafetyCenter
                plan={plan}
                option={option}
                lang={lang}
                autoExpand={settings.autoExpandSafety}
                onGoPlanner={() => setSection('planner')}
              />
              <div className="mt-5">
                <RoadReports plan={plan} reports={reports} lang={lang} onSent={(r) => setReports((list) => [r, ...list])} />
              </div>
            </div>
          )}

          {/* ───────── MY SAVED TRIPS ───────── */}
          {section === 'trips' && (
            <div className="mx-auto max-w-5xl space-y-5">
              {plan && (
                <ReminderCard
                  plan={plan}
                  trip={trip}
                  onSaved={handleSaved}
                  onRechecked={(t, p) => {
                    handleSaved(t);
                    show(p);
                  }}
                  lang={lang}
                />
              )}

              <Journeys
                recent={recent}
                lang={lang}
                busy={busy}
                onReplan={(r) => {
                  const nowS = Math.floor(Date.now() / 1000);
                  // Same clock time; move to the next day(s) if that time has passed.
                  let startS = r.plannedStartS;
                  while (startS < nowS + 600) startS += 86400;
                  setSyncedTrip({ from: r.from, to: r.to, plannedStartS: startS });
                  setSection('planner');
                  void run(r.from, r.to, new Date(startS * 1000));
                }}
                onRemove={(key) => setRecent(removeRecentRoute(key))}
              />

              <section className="ww-card rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {lang === 'hi' ? 'इस ब्राउज़र पर सहेजी गई यात्राएँ' : 'Saved Trips on This Device'}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {lang === 'hi'
                        ? 'ईमेल रिमाइंडर के साथ सहेजी गई वास्तविक यात्राएँ।'
                        : 'Trips you saved for automated evening-before & 2-hour-prior fog re-checks.'}
                    </p>
                  </div>
                  <IconBookmark className="h-5 w-5 text-cyan-400 shrink-0" />
                </div>

                {savedTrips.length === 0 ? (
                  <div className="rounded-xl bg-slate-950/60 border border-slate-400/10 p-6 text-center">
                    <p className="text-sm text-slate-300">
                      {lang === 'hi' ? 'अभी कोई सहेजी गई यात्रा नहीं है।' : 'No saved trips yet.'}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {lang === 'hi'
                        ? 'रूट प्लान करें और "याद दिलाएँ" पर अपना ईमेल दर्ज करें।'
                        : 'Plan a route and add your email in the reminder card to track fog changes automatically.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSection('planner')}
                      className="mt-4 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110 cursor-pointer"
                    >
                      {lang === 'hi' ? 'यात्रा प्लान करें' : 'Plan a Trip'}
                    </button>
                  </div>
                ) : (
                  <ul className="space-y-2.5">
                    {savedTrips.map((st) => {
                      const active = trip?.id === st.id;
                      return (
                        <li
                          key={st.id}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 transition ${
                            active
                              ? 'border-emerald-400/40 bg-emerald-500/8'
                              : 'border-slate-400/12 bg-slate-950/60 hover:border-cyan-400/30'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white">
                              {st.fromName} → {st.toName}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-400">
                              {dayIst(st.plannedStartS)}, {timeIst(st.plannedStartS)} · {st.email}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                openSavedTrip(st.id);
                                setSection('planner');
                              }}
                              className="rounded-lg bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-400/30 transition hover:bg-cyan-500/25 cursor-pointer"
                            >
                              {lang === 'hi' ? 'खोलें' : 'Open'}
                            </button>
                            <button
                              type="button"
                              aria-label="Remove from local list"
                              onClick={() => setSavedTrips(removeSavedTrip(st.id))}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                            >
                              <IconTrash className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* ───────── SETTINGS ───────── */}
          {section === 'settings' && (
            <div className="mx-auto max-w-5xl">
              <SettingsView
                settings={settings}
                onUpdate={updateSettings}
                savedCount={savedTrips.length}
                onClearSaved={() => {
                  clearSavedTrips();
                  setSavedTrips([]);
                  clearRecentRoutes();
                  setRecent([]);
                }}
                routeSource={plan?.route.source}
              />
            </div>
          )}
        </main>
      </div>
      <TripChat plan={plan} reports={reports} selected={selected} lang={lang} />
    </div>
  );
}
