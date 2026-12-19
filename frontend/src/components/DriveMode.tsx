import { useEffect, useRef, useState } from 'react';
import type { PlanResponse, Report, StartOption } from '../lib/api';
import { speak } from '../lib/alerts';
import { KIND_META } from './RoadReports';
import { nextFog, routeProgress, type Fix } from '../lib/position';

type Lang = 'en' | 'hi';

interface Props {
  plan: PlanResponse;
  option: StartOption;
  lang: Lang;
  /** The live position, for the map dot (null when drive mode is off). */
  onPosition: (fix: Fix | null) => void;
  /** Other drivers' reports, to warn about the ones ahead. */
  reports?: Report[];
}

/** Follows the phone's position along the planned route and says how far the next fog stretch is. */
export default function DriveMode({ plan, option, lang, onPosition, reports = [] }: Props) {
  const hi = lang === 'hi';
  const [on, setOn] = useState(false);
  const [fix, setFix] = useState<Fix | null>(null);
  const [error, setError] = useState<string | null>(null);
  const watch = useRef<number | null>(null);

  useEffect(() => {
    if (!on) return;
    if (!('geolocation' in navigator)) {
      setError(hi ? 'यह ब्राउज़र लोकेशन नहीं दे सकता।' : 'This browser cannot share location.');
      setOn(false);
      return;
    }
    watch.current = navigator.geolocation.watchPosition(
      (p) => {
        const f = { lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: p.coords.accuracy };
        setFix(f);
        setError(null);
        onPosition(f);
      },
      (e) => {
        setError(
          e.code === e.PERMISSION_DENIED
            ? hi ? 'लोकेशन की अनुमति नहीं मिली।' : 'Location permission was denied.'
            : hi ? 'लोकेशन नहीं मिल रही।' : 'Waiting for a location fix…',
        );
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 },
    );
    return () => {
      if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
      watch.current = null;
      onPosition(null);
    };
  }, [on, hi, onPosition]);

  const prog = fix ? routeProgress(plan, fix.lat, fix.lon) : null;
  const offRoute = prog != null && prog.offKm > 5;
  const ahead = prog && !offRoute ? nextFog(plan, option, prog.index, prog.km) : null;
  const leftKm = prog ? Math.max(0, Math.round(plan.route.distanceKm - prog.km)) : null;

  // Reports on this road within the next 15 km.
  const hazards =
    prog && !offRoute
      ? reports
          .map((r) => ({ r, at: routeProgress(plan, r.lat, r.lon) }))
          .filter((x) => x.at.offKm <= 3 && x.at.km >= prog.km - 0.5 && x.at.km - prog.km <= 15)
          .sort((a, b) => a.at.km - b.at.km)
      : [];
  const announced = useRef(new Set<string>());
  const nextHazard = hazards[0];
  useEffect(() => {
    if (!on || !nextHazard || announced.current.has(nextHazard.r.id)) return;
    announced.current.add(nextHazard.r.id);
    const m = KIND_META[nextHazard.r.kind];
    const km = Math.max(0, Math.round(nextHazard.at.km - (prog?.km ?? 0)));
    speak(
      hi ? `सावधान। ${km} किलोमीटर आगे ${m.hi}, ड्राइवर ने बताया है।` : `Careful. ${m.en} reported ${km} kilometres ahead.`,
      lang,
    );
    navigator.vibrate?.([300, 150, 300]);
  }, [on, nextHazard, hi, lang, prog?.km]);

  return (
    <div className="ww-card rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">{hi ? 'ड्राइव मोड' : 'Drive mode'}</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {hi
              ? 'आपकी लोकेशन मार्ग पर दिखाता है और बताता है अगला कोहरा कितनी दूर है। लोकेशन फ़ोन पर ही रहती है।'
              : 'Shows where you are on the route and how far the next fog stretch is. Your location stays on this device.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOn((v) => !v)}
          aria-pressed={on}
          className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
            on ? 'bg-red-500/90 text-white hover:bg-red-500' : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
          }`}
        >
          {on ? (hi ? 'बंद करें' : 'Stop') : hi ? 'शुरू करें' : 'Start'}
        </button>
      </div>

      {on && (
        <div className="mt-4 space-y-2 text-sm" aria-live="polite">
          {error && <p className="text-amber-300">{error}</p>}
          {!fix && !error && <p className="text-slate-400">{hi ? 'लोकेशन ढूँढ रहे हैं…' : 'Finding your location…'}</p>}
          {prog && offRoute && (
            <p className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-amber-200">
              {hi
                ? `आप इस मार्ग से ${Math.round(prog.offKm)} किमी दूर हैं। मार्ग पर आने पर यहाँ जानकारी दिखेगी।`
                : `You are ${Math.round(prog.offKm)} km from this route. Details show once you are on it.`}
            </p>
          )}
          {prog && !offRoute && (
            <>
              <p className="text-slate-300">
                {hi
                  ? `${Math.round(prog.km)} किमी तय · ${leftKm} किमी बाकी`
                  : `${Math.round(prog.km)} km done · ${leftKm} km to go`}
              </p>
              {nextHazard && (
                <p className="rounded-xl border border-amber-300/50 bg-amber-500/20 px-3 py-2 font-semibold text-amber-100" role="alert">
                  {KIND_META[nextHazard.r.kind].icon}{' '}
                  {hi
                    ? `${Math.max(0, Math.round(nextHazard.at.km - prog.km))} किमी आगे ${KIND_META[nextHazard.r.kind].hi} (ड्राइवर रिपोर्ट)`
                    : `${KIND_META[nextHazard.r.kind].en} reported ${Math.max(0, Math.round(nextHazard.at.km - prog.km))} km ahead`}
                  {nextHazard.r.note && <span className="block text-xs font-normal">{nextHazard.r.note}</span>}
                </p>
              )}
              {ahead ? (
                <p
                  className={`rounded-xl px-3 py-2 font-semibold ${
                    ahead.level === 'H' ? 'bg-red-500/15 text-red-200' : 'bg-amber-500/15 text-amber-200'
                  }`}
                >
                  {ahead.inKm === 0
                    ? hi
                      ? `आप अभी ${ahead.level === 'H' ? 'घने' : 'मध्यम'} कोहरे वाले हिस्से में हैं (${ahead.lengthKm} किमी)। धीमे चलें।`
                      : `You are in a ${ahead.level === 'H' ? 'high' : 'medium'} fog stretch now (${ahead.lengthKm} km). Slow down.`
                    : hi
                      ? `अगला ${ahead.level === 'H' ? 'घना' : 'मध्यम'} कोहरा ${ahead.inKm} किमी आगे, ${ahead.lengthKm} किमी लंबा`
                      : `Next ${ahead.level === 'H' ? 'high' : 'medium'} fog stretch in ${ahead.inKm} km, ${ahead.lengthKm} km long`}
                </p>
              ) : (
                <p className="rounded-xl bg-emerald-500/15 px-3 py-2 font-semibold text-emerald-200">
                  {nextHazard
                    ? hi
                      ? 'पूर्वानुमान में आगे कोहरा नहीं, पर ऊपर की ड्राइवर रिपोर्ट पर भरोसा करें।'
                      : 'The forecast shows no fog ahead, but go by the driver report above.'
                    : hi
                      ? 'आगे के रास्ते पर कोहरा नहीं दिख रहा।'
                      : 'No fog stretch ahead on this route.'}
                </p>
              )}
              <p className="text-[11px] text-slate-500">
                {hi ? 'चुने गए प्रस्थान समय के पूर्वानुमान पर आधारित।' : 'Based on the forecast for the start time you picked.'}{' '}
                ±{Math.round(fix!.accuracyM)} m
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
