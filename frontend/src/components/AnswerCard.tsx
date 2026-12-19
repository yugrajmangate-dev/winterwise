import { useEffect, useRef, useState } from 'react';
import { speakText, type PlanResponse, type StartOption } from '../lib/api';
import { dayIst, hoursMinutes, timeIst } from '../lib/format';
import { downloadCalendar, googleCalendarUrl, shareText, shareToFamily, tripLink } from '../lib/share';
import type { Lang } from '../lib/storage';
import {
  IconCalendar,
  IconShare,
  IconShield,
  IconSparkles,
  IconStop,
  IconVolume,
} from './Icons';

interface Props {
  plan: PlanResponse;
  selected: StartOption;
  tripId?: string | null;
  lang: Lang;
  onLangChange: (l: Lang) => void;
  autoExpandSafety?: boolean;
}

const CONF_STYLE: Record<string, string> = {
  high: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/35',
  medium: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/35',
  low: 'bg-slate-500/20 text-slate-300 ring-1 ring-slate-400/30',
};

const SAFETY_TIPS = {
  en: [
    'Slow down so you can stop well within the distance you can see.',
    'Use low beam and fog lamps; high beam reflects off fog and reduces visibility.',
    'Keep a generous following gap and track the left edge line, not tail lights ahead.',
    'Never stop on the carriageway; pull completely off the road with hazard lights on.',
  ],
  hi: [
    'गति धीमी रखें ताकि जितनी दूरी दिखाई दे, उतनी ही दूरी में गाड़ी रोक सकें।',
    'लो बीम और फॉग लैंप का उपयोग करें; हाई बीम कोहरे से टकराकर आँखों को चौंधियाता है।',
    'आगे की गाड़ी से लंबी दूरी रखें और टेल लाइट के बजाय बाएँ किनारे की रेखा का अनुसरण करें।',
    'मुख्य सड़क पर कभी न रुकें; रुकना ज़रूरी हो तो सड़क से पूरी तरह हटकर हैज़र्ड लाइट जलाएँ।',
  ],
};

export default function AnswerCard({
  plan,
  selected,
  tripId,
  lang,
  onLangChange,
  autoExpandSafety = true,
}: Props) {
  const [voice, setVoice] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [voiceErr, setVoiceErr] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    audio.current?.pause();
    audio.current = null;
    setVoice('idle');
  }, [plan, lang]);

  useEffect(() => {
    return () => {
      audio.current?.pause();
      audio.current = null;
    };
  }, []);

  const listen = async () => {
    if (voice === 'playing') {
      audio.current?.pause();
      setVoice('idle');
      return;
    }
    setVoice('loading');
    setVoiceErr(null);
    try {
      const r = await speakText(plan.answer[lang], lang);
      const a = new Audio(`data:audio/mpeg;base64,${r.audio}`);
      a.onended = () => setVoice('idle');
      audio.current = a;
      await a.play();
      setVoice('playing');
    } catch (e) {
      setVoice('idle');
      setVoiceErr(e instanceof Error ? e.message : 'Could not read it aloud.');
    }
  };

  const link = tripLink(tripId);
  const { best, planned, confidence, confidenceReason } = plan.result;
  const moved = best.startS !== planned.startS;
  const fogKm = (o: StartOption) => o.highKm + o.mediumKm;
  const savedKm = Math.max(0, fogKm(planned) - fogKm(best));
  const viewingBest = selected.startS === best.startS;
  const selFog = fogKm(selected);

  const severityRing =
    selected.highKm > 0
      ? 'border-red-500/25 shadow-[0_0_32px_-16px_rgba(239,68,68,0.45)]'
      : selected.mediumKm > 0
        ? 'border-amber-500/25 shadow-[0_0_32px_-16px_rgba(245,158,11,0.4)]'
        : 'border-emerald-500/25 shadow-[0_0_32px_-16px_rgba(16,185,129,0.4)]';

  const gCalUrl = googleCalendarUrl(plan, link, lang);

  return (
    <section className={`ww-card rounded-2xl p-5 border ${severityRing}`}>
      {/* Route & Headline */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-400">
            <span className="text-cyan-300">{plan.from.name}</span> →{' '}
            <span className="text-emerald-300">{plan.to.name}</span> ·{' '}
            <span className="tabular-nums">{Math.round(plan.route.distanceKm)} km</span> ·{' '}
            {hoursMinutes(plan.route.durationS)}
          </p>
          <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white leading-tight">
            {moved
              ? lang === 'hi'
                ? `${timeIst(best.startS)} बजे निकलें`
                : `Leave at ${timeIst(best.startS)}`
              : lang === 'hi'
                ? `आपका ${timeIst(planned.startS)} का समय सबसे बेहतर है`
                : `Your ${timeIst(planned.startS)} start is best`}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {dayIst(best.startS)}
            {moved && (
              <>
                {' '}
                · {lang === 'hi' ? `${timeIst(planned.startS)} के बजाय` : `instead of ${timeIst(planned.startS)}`}
              </>
            )}{' '}
            · {lang === 'hi' ? 'अनुमानित आगमन' : 'ETA'} <span className="text-slate-200 font-medium">{timeIst(best.arriveS)}</span>
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${CONF_STYLE[confidence]}`}>
            {confidence} {lang === 'hi' ? 'विश्वसनीयता' : 'confidence'}
          </span>
          {savedKm > 0 && (
            <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300 ring-1 ring-cyan-400/25 tabular-nums">
              {lang === 'hi' ? `${savedKm} किमी कम कोहरा` : `Avoid ${savedKm} km fog`}
            </span>
          )}
        </div>
      </div>

      {/* Planned vs Selected KPI grid */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-slate-950/60 border border-slate-400/12 p-3.5 text-center">
          <div className="text-[11px] font-medium text-slate-400">
            {lang === 'hi' ? 'आपकी योजना' : 'Your plan'} · {timeIst(planned.startS)}
          </div>
          <div className={`mt-1 text-2xl font-extrabold tabular-nums ${fogKm(planned) > 0 ? 'text-fog-high' : 'text-emerald-400'}`}>
            {fogKm(planned)} <span className="text-sm font-semibold">km</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {planned.highKm} km {lang === 'hi' ? 'अधिक जोखिम' : 'high risk'}
          </div>
        </div>

        <div className="rounded-xl bg-slate-950/60 border border-cyan-400/20 p-3.5 text-center">
          <div className="text-[11px] font-medium text-cyan-300">
            {viewingBest
              ? lang === 'hi'
                ? 'सर्वोत्तम'
                : 'Best'
              : lang === 'hi'
                ? 'चयनित'
                : 'Selected'}{' '}
            · {timeIst(selected.startS)}
          </div>
          <div
            className={`mt-1 text-2xl font-extrabold tabular-nums ${
              selFog === 0 ? 'text-emerald-400' : selected.highKm > 0 ? 'text-fog-high' : 'text-amber-400'
            }`}
          >
            {selFog} <span className="text-sm font-semibold">km</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {selected.highKm} km {lang === 'hi' ? 'अधिक जोखिम' : 'high risk'}
          </div>
        </div>
      </div>

      {/* Confidence reason (real API insight) */}
      {confidenceReason && (
        <p className="mt-3 rounded-xl bg-slate-900/65 border border-slate-400/10 px-3 py-2 text-xs text-slate-300 leading-relaxed">
          <span className="font-semibold text-cyan-300">
            {lang === 'hi' ? 'आधार:' : 'Why this confidence:'}{' '}
          </span>
          {confidenceReason}
        </p>
      )}

      {/* Language toggle + AI/Template answer */}
      <div className="mt-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-slate-950/70 p-0.5 ring-1 ring-slate-400/15" role="tablist">
            {(['en', 'hi'] as const).map((l) => (
              <button
                key={l}
                type="button"
                role="tab"
                aria-selected={lang === l}
                onClick={() => onLangChange(l)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                  lang === l ? 'bg-cyan-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                {l === 'en' ? 'English' : 'हिंदी'}
              </button>
            ))}
          </div>
          {plan.answer.by && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
              <IconSparkles className="h-3 w-3 text-cyan-400" />
              {plan.answer.by}
            </span>
          )}
        </div>

        <p className="text-sm leading-relaxed text-slate-100" lang={lang}>
          {plan.answer[lang]}
        </p>

        {/* Action buttons */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void listen()}
            disabled={voice === 'loading'}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-cyan-400/40 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {voice === 'playing' ? <IconStop className="h-3.5 w-3.5 text-cyan-400" /> : <IconVolume className="h-3.5 w-3.5 text-cyan-400" />}
            {voice === 'loading'
              ? lang === 'hi'
                ? 'लोड हो रहा है…'
                : 'Loading…'
              : voice === 'playing'
                ? lang === 'hi'
                  ? 'रोकें'
                  : 'Stop'
                : lang === 'hi'
                  ? 'सुनें'
                  : 'Listen'}
          </button>

          <button
            type="button"
            onClick={() => void shareToFamily(shareText(plan, lang, link))}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#22c55e] px-3 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110 cursor-pointer"
          >
            <IconShare className="h-3.5 w-3.5" />
            {lang === 'hi' ? 'परिवार को भेजें' : 'Send to family'}
          </button>

          <button
            type="button"
            onClick={() => downloadCalendar(plan, link, lang)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-cyan-400/40 hover:bg-slate-800 cursor-pointer"
          >
            <IconCalendar className="h-3.5 w-3.5 text-cyan-400" />
            {lang === 'hi' ? '.ics कैलेंडर' : 'Download .ics'}
          </button>

          <a
            href={gCalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:border-cyan-400/40 hover:bg-slate-800"
          >
            <IconCalendar className="h-3.5 w-3.5" />
            {lang === 'hi' ? 'Google कैलेंडर' : 'Google Calendar'}
          </a>
        </div>

        {voiceErr && <p className="mt-2 text-xs text-red-300">{voiceErr}</p>}
      </div>

      {/* Fog stretches summary (real API data) */}
      {(viewingBest ? plan.bestStretches : plan.plannedStretches).length > 0 && (
        <div className="mt-4 rounded-xl bg-slate-950/50 border border-slate-400/10 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            {lang === 'hi' ? 'मुख्य कोहरा खंड' : 'Key Fog Stretches'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(viewingBest ? plan.bestStretches : plan.plannedStretches).map((st, idx) => {
              const townRange =
                lang === 'hi'
                  ? st.fromTownHi && st.toTownHi
                    ? `${st.fromTownHi}–${st.toTownHi}`
                    : ''
                  : st.fromTown && st.toTown
                    ? `${st.fromTown}–${st.toTown}`
                    : '';
              return (
                <span
                  key={`${st.fromKm}-${st.toKm}-${idx}`}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium tabular-nums ${
                    st.level === 'high'
                      ? 'bg-red-500/15 text-red-300 ring-1 ring-red-400/30'
                      : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30'
                  }`}
                >
                  {townRange ? `${townRange} · ` : ''}
                  {Math.round(st.fromKm)}–{Math.round(st.toKm)} km ·{' '}
                  {st.level === 'high' ? (lang === 'hi' ? 'अधिक' : 'High') : lang === 'hi' ? 'मध्यम' : 'Medium'} (
                  {timeIst(st.fromS)})
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Safety instructions (EN/HI + Highway Emergency Helplines) */}
      {(selFog > 0 || fogKm(planned) > 0) && (
        <details
          open={autoExpandSafety && selected.highKm > 0}
          className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/8 p-3.5 text-xs"
        >
          <summary className="flex cursor-pointer items-center gap-2 font-semibold text-amber-200">
            <IconShield className="h-4 w-4 text-amber-400 shrink-0" />
            {lang === 'hi' ? 'यदि कोहरे में गाड़ी चलानी पड़े तो सुरक्षा निर्देश' : 'Fog Driving Safety Checklist'}
          </summary>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-slate-200 leading-relaxed">
            {SAFETY_TIPS[lang].map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-3 border-t border-amber-400/15 pt-2.5 text-[11px] text-amber-200/90">
            <span>
              <strong>112</strong> · {lang === 'hi' ? 'राष्ट्रीय आपातकाल' : 'Emergency'}
            </span>
            <span>
              <strong>1033</strong> · {lang === 'hi' ? 'NHAI हाईवे हेल्पलाइन' : 'NHAI Highway Helpline'}
            </span>
          </div>
        </details>
      )}
    </section>
  );
}
