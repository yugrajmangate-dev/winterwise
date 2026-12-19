import { useEffect, useState } from 'react';
import type { Spot } from '../lib/api';
import { defaultStart, fromIstInput, toIstInput } from '../lib/format';
import type { Lang } from '../lib/storage';
import { IconClock, IconSparkles, IconSwap } from './Icons';
import PlaceInput from './PlaceInput';
import { locateOnce, nameSpot } from '../lib/position';

export const PRESETS: { label: string; from: Spot; to: Spot }[] = [
  { label: 'Delhi → Agra', from: { name: 'Delhi', lat: 28.6139, lon: 77.209 }, to: { name: 'Agra', lat: 27.1767, lon: 78.0081 } },
  { label: 'Lucknow → Agra', from: { name: 'Lucknow', lat: 26.8467, lon: 80.9462 }, to: { name: 'Agra', lat: 27.1767, lon: 78.0081 } },
  { label: 'Delhi → Chandigarh', from: { name: 'Delhi', lat: 28.6139, lon: 77.209 }, to: { name: 'Chandigarh', lat: 30.7333, lon: 76.7794 } },
  { label: 'Amritsar → Ludhiana', from: { name: 'Amritsar', lat: 31.634, lon: 74.8723 }, to: { name: 'Ludhiana', lat: 30.901, lon: 75.8573 } },
];

const IST_MS = 5.5 * 3600 * 1000;

function istPreset(dayOffset: number, hour: number): string {
  const nowIst = new Date(Date.now() + IST_MS);
  const t = new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() + dayOffset, hour, 0));
  return t.toISOString().slice(0, 16);
}

interface Props {
  busy: boolean;
  onSubmit: (from: Spot, to: Spot, start: Date) => void;
  lang: Lang;
  syncedTrip?: { from: Spot; to: Spot; plannedStartS: number } | null;
  /** The user's location, once allowed: fills From until the user picks something else. */
  myFix?: { lat: number; lon: number } | null;
}

export default function TripForm({ busy, onSubmit, lang, syncedTrip, myFix }: Props) {
  const [from, setFrom] = useState<Spot | null>(PRESETS[0]!.from);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [fromTouched, setFromTouched] = useState(false);

  // Start from where the user is, unless they already chose a start or a trip is being shown.
  useEffect(() => {
    if (!myFix || fromTouched || syncedTrip) return;
    setFrom({ name: nameSpot(myFix.lat, myFix.lon), lat: myFix.lat, lon: myFix.lon });
  }, [myFix, fromTouched, syncedTrip]);
  const [to, setTo] = useState<Spot | null>(PRESETS[0]!.to);
  const [start, setStart] = useState(defaultStart());

  // Sync form fields when a saved trip is reopened (?trip=<id> or from My Saved Trips).
  useEffect(() => {
    if (!syncedTrip) return;
    setFrom(syncedTrip.from);
    setTo(syncedTrip.to);
    setStart(toIstInput(syncedTrip.plannedStartS));
  }, [syncedTrip]);

  const ready = !!from && !!to && !!start && !busy;

  const swap = () => {
    setFromTouched(true);
    setFrom(to);
    setTo(from);
  };

  const quickTimes = [
    { label: lang === 'hi' ? 'आज रात 10 बजे' : 'Tonight 10 PM', value: istPreset(0, 22) },
    { label: lang === 'hi' ? 'कल सुबह 5 बजे' : 'Tomorrow 5 AM', value: istPreset(1, 5) },
    { label: lang === 'hi' ? 'कल सुबह 8 बजे' : 'Tomorrow 8 AM', value: istPreset(1, 8) },
  ];

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (from && to) onSubmit(from, to, fromIstInput(start));
      }}
    >
      {/* Popular corridors */}
      <div>
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          {lang === 'hi' ? 'लोकप्रिय मार्ग' : 'Popular Winter Corridors'}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => {
            const active = from?.name === p.from.name && to?.name === p.to.name;
            return (
              <button
                key={p.label}
                type="button"
                className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                    : 'bg-slate-900/70 text-slate-300 ring-1 ring-slate-400/15 hover:ring-cyan-400/40 hover:text-white'
                }`}
                onClick={() => {
                  setFromTouched(true);
                  setFrom(p.from);
                  setTo(p.to);
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* From / Swap / To */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <PlaceInput
          label={lang === 'hi' ? 'कहाँ से' : 'From'}
          value={from}
          onChange={(v) => {
            setFromTouched(true);
            setFrom(v);
          }}
          placeholder="e.g. Delhi"
          dotClass="bg-cyan-400"
        />
        <button
          type="button"
          onClick={swap}
          title={lang === 'hi' ? 'स्थान बदलें' : 'Swap origin and destination'}
          aria-label="Swap origin and destination"
          className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-slate-400/20 bg-slate-900/80 text-cyan-300 transition hover:border-cyan-400/50 hover:bg-cyan-500/15 hover:text-white cursor-pointer sm:mb-0.5"
        >
          <IconSwap className="h-4 w-4" />
        </button>
        <PlaceInput
          label={lang === 'hi' ? 'कहाँ तक' : 'To'}
          value={to}
          onChange={setTo}
          placeholder="e.g. Agra"
          dotClass="bg-emerald-400"
        />
      </div>
      <div className="-mt-2">
        <button
          type="button"
          disabled={locating}
          onClick={async () => {
            setLocating(true);
            setLocError(null);
            try {
              const f = await locateOnce();
              setFrom({ name: nameSpot(f.lat, f.lon), lat: f.lat, lon: f.lon });
            } catch (e) {
              setLocError((e as Error).message);
            } finally {
              setLocating(false);
            }
          }}
          className="mt-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 disabled:opacity-60 cursor-pointer"
        >
          ◎ {locating ? (lang === 'hi' ? 'ढूँढ रहे हैं…' : 'Locating…') : lang === 'hi' ? 'शुरुआत: मेरी लोकेशन' : 'Start from my location'}
        </button>
        {locError && <p className="mt-1 text-[11px] text-amber-300">{locError}</p>}
      </div>

      {/* Date / Time + Quick chips */}
      <div className="space-y-2">
        <label className="block">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <IconClock className="h-3.5 w-3.5 text-cyan-400" />
            {lang === 'hi' ? 'योजना समय (भारतीय समय)' : 'Planned Departure (IST)'}
          </span>
          <input
            type="datetime-local"
            className="mt-1.5 w-full rounded-xl border border-slate-400/20 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            required
          />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {quickTimes.map((qt) => (
            <button
              key={qt.label}
              type="button"
              onClick={() => setStart(qt.value)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                start === qt.value
                  ? 'bg-slate-800 text-cyan-300 ring-1 ring-cyan-400/40'
                  : 'bg-slate-900/60 text-slate-400 ring-1 ring-slate-400/12 hover:text-slate-100'
              }`}
            >
              {qt.label}
            </button>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={!ready}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none cursor-pointer"
      >
        <IconSparkles className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
        {busy
          ? lang === 'hi'
            ? 'मार्ग पर कोहरा जाँचा जा रहा है…'
            : 'Analyzing fog along route…'
          : lang === 'hi'
            ? 'कब निकलना चाहिए?'
            : 'Analyze Best Departure Time'}
      </button>
    </form>
  );
}
