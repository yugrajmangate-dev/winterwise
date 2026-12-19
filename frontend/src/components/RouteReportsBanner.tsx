import type { PlanResponse, Report } from '../lib/api';
import { shareAlert } from '../lib/alerts';
import { placeName, routeProgress } from '../lib/position';
import { KIND_META } from './RoadReports';

type Lang = 'en' | 'hi';

/** Reports from other drivers that sit on this route (within 3 km), newest first. */
export function reportsOnRoute(plan: PlanResponse, reports: Report[]) {
  return reports
    .map((r) => ({ r, at: routeProgress(plan, r.lat, r.lon) }))
    .filter((x) => x.at.offKm <= 3)
    .sort((a, b) => b.r.createdAtS - a.r.createdAtS);
}

export default function RouteReportsBanner({ plan, reports, lang }: { plan: PlanResponse; reports: Report[]; lang: Lang }) {
  const hi = lang === 'hi';
  const on = reportsOnRoute(plan, reports);
  if (on.length === 0) return null;
  return (
    <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4" role="alert">
      <div className="text-sm font-semibold text-amber-200">
        {hi ? `⚠ आपके रास्ते पर ड्राइवरों की ${on.length} रिपोर्ट (पिछले 6 घंटे)` : `⚠ ${on.length} driver report${on.length > 1 ? 's' : ''} on your route (last 6 hours)`}
      </div>
      <ul className="mt-2 space-y-1.5">
        {on.slice(0, 4).map(({ r, at }) => {
          const m = KIND_META[r.kind];
          const where = placeName(r.lat, r.lon, lang);
          const mins = Math.max(0, Math.round((Date.now() / 1000 - r.createdAtS) / 60));
          return (
            <li key={r.id} className="flex items-center justify-between gap-2 text-sm text-amber-100">
              <span className="min-w-0">
                {m.icon} {hi ? m.hi : m.en} · {hi ? `${Math.round(at.km)} किमी पर` : `km ${Math.round(at.km)}`}
                {where ? ` (${where})` : ''} · {hi ? `${mins} मिनट पहले` : `${mins} min ago`}
                {r.note && <span className="block truncate text-xs text-amber-200/80">{r.note}</span>}
              </span>
              <button
                type="button"
                onClick={() => void shareAlert(r, lang)}
                className="shrink-0 rounded-lg bg-amber-400/20 px-2.5 py-1 text-xs font-semibold text-amber-100 ring-1 ring-amber-300/40 hover:bg-amber-400/30 cursor-pointer"
              >
                {hi ? 'दूसरों को बताएँ' : 'Warn others'}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
