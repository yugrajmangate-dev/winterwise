/** Plain-text facts about the current plan, sent with each chat question so answers use real numbers. */
import type { PlanResponse, Report } from './api';
import { dayIst, timeIst } from './format';
import { reportsOnRoute } from '../components/RouteReportsBanner';

const when = (s: number) => `${dayIst(s)} ${timeIst(s)} IST`;

export function chatContext(plan: PlanResponse | null, reports: Report[], selected: number): string {
  if (!plan) return '';
  const { result } = plan;
  const opt = result.options[selected] ?? result.planned;
  const lines = [
    `Route: ${plan.from.name} to ${plan.to.name}, ${Math.round(plan.route.distanceKm)} km, about ${Math.round(plan.route.durationS / 360) / 10} h driving.`,
    `Now: ${when(plan.generatedAtS)}.`,
    `Planned start ${when(result.planned.startS)}: ${result.planned.highKm} km high fog risk, ${result.planned.mediumKm} km medium.`,
    `Safest start ${when(result.best.startS)} (arrive ${timeIst(result.best.arriveS)}): ${result.best.highKm} km high, ${result.best.mediumKm} km medium.`,
    `Start the user is looking at on the slider ${when(opt.startS)}: ${opt.highKm} km high, ${opt.mediumKm} km medium.`,
    `Forecast confidence: ${result.confidence} (${result.confidenceReason}).`,
    'Other start times (start: high km / medium km): ' +
      result.options.slice(0, 16).map((o) => `${timeIst(o.startS)} ${o.highKm}/${o.mediumKm}`).join(', ') + '.',
  ];
  const stretch = (s: PlanResponse['bestStretches'][number]) =>
    `${s.level} km ${Math.round(s.fromKm)}-${Math.round(s.toKm)}${s.fromTown ? ` (${s.fromTown}${s.toTown && s.toTown !== s.fromTown ? ` to ${s.toTown}` : ''})` : ''}, ${timeIst(s.fromS)}-${timeIst(s.toS)}`;
  if (plan.plannedStretches.length) lines.push('Fog stretches at planned start: ' + plan.plannedStretches.slice(0, 6).map(stretch).join('; ') + '.');
  if (plan.bestStretches.length) lines.push('Fog stretches at safest start: ' + plan.bestStretches.slice(0, 6).map(stretch).join('; ') + '.');
  else lines.push('No medium or high fog stretches at the safest start.');
  if (plan.airports.length)
    lines.push('Airports near the route (METAR): ' + plan.airports.slice(0, 6).map((a) =>
      `${a.name} ${a.visibilityM == null ? 'visibility unknown' : `${a.visibilityM} m`}${a.fog ? ' fog' : ''} at ${timeIst(a.timeS)}`).join('; ') + '.');
  for (const alt of plan.alternatives.slice(0, 2))
    lines.push(`Other road${alt.via ? ` via ${alt.via}` : ''}: ${Math.round(alt.distanceKm)} km; at its safest start ${timeIst(alt.best.startS)} it has ${alt.best.highKm} km high fog.`);
  const on = reportsOnRoute(plan, reports);
  if (on.length)
    lines.push('Driver reports on this route (last 6 h): ' + on.slice(0, 5).map(({ r, at }) =>
      `${r.kind} at km ${Math.round(at.km)}${r.note ? ` "${r.note}"` : ''}`).join('; ') + '.');
  return lines.join('\n');
}
