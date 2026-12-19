import { haversineKm } from '../../../backend/src/core/geo';
import type { Report } from '../lib/api';
import { shareAlert } from '../lib/alerts';
import { timeIst } from '../lib/format';
import { placeName } from '../lib/position';
import { KIND_META } from './RoadReports';

type Lang = 'en' | 'hi';

/** Shown when someone opens a shared alert link: what was reported at that spot. */
export default function NearAlertCard({
  near,
  reports,
  lang,
  onPlan,
}: {
  near: { lat: number; lon: number };
  reports: Report[];
  lang: Lang;
  onPlan: () => void;
}) {
  const hi = lang === 'hi';
  const close = reports
    .map((r) => ({ r, d: haversineKm(near.lat, near.lon, r.lat, r.lon) }))
    .filter((x) => x.d <= 5)
    .sort((a, b) => a.d - b.d);
  const top = close[0]?.r;
  const where = placeName(near.lat, near.lon, lang);
  return (
    <div className="absolute left-3 right-3 top-14 z-20 mx-auto max-w-md rounded-2xl bg-[#071021]/95 p-4 shadow-2xl ring-1 ring-amber-300/40 backdrop-blur-xl sm:left-3 sm:right-auto sm:w-[380px]">
      {top ? (
        <>
          <div className="text-base font-bold text-amber-200">
            {KIND_META[top.kind].icon} {hi ? KIND_META[top.kind].hi : KIND_META[top.kind].en}
            {where && <span className="font-medium text-slate-300"> · {hi ? `${where} के पास` : `near ${where}`}</span>}
          </div>
          {top.note && <p className="mt-1 text-sm text-slate-200">{top.note}</p>}
          <p className="mt-1 text-xs text-slate-400">
            {hi ? `ड्राइवर रिपोर्ट, ${timeIst(top.createdAtS)}` : `Driver report, ${timeIst(top.createdAtS)}`}
            {close.length > 1 && (hi ? ` · यहाँ ${close.length} रिपोर्ट` : ` · ${close.length} reports here`)}
          </p>
        </>
      ) : (
        <p className="text-sm text-slate-300">
          {hi
            ? 'यह रिपोर्ट अब नहीं है (रिपोर्ट 6 घंटे बाद हट जाती हैं)। फिर भी निकलने से पहले कोहरा जाँच लें।'
            : 'This report has expired (reports disappear after 6 hours). Still, check the fog before you leave.'}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onPlan} className="rounded-xl bg-cyan-500 px-3.5 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer">
          {hi ? 'मेरी यात्रा जाँचें' : 'Check my drive'}
        </button>
        {top && (
          <button
            type="button"
            onClick={() => void shareAlert(top, lang)}
            className="rounded-xl bg-slate-800 px-3.5 py-2 text-sm font-semibold text-cyan-200 ring-1 ring-slate-600 hover:bg-slate-700 cursor-pointer"
          >
            {hi ? 'आगे भेजें' : 'Forward'}
          </button>
        )}
      </div>
    </div>
  );
}
