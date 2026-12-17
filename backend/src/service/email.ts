/**
 * The re-check email. Table layout with inline styles so it looks the same in
 * Gmail, Outlook and phone mail apps; colours match the web app.
 */
import { formatIst } from '../core/time';
import type { CheckSummary, Trip } from './tripTypes';

const C = {
  ink: '#0f172a',
  muted: '#64748b',
  line: '#e2e8f0',
  page: '#eef2f6',
  high: '#dc2626',
  medium: '#f59e0b',
  low: '#16a34a',
  lowSoft: '#bbf7d0',
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Noto Sans','Noto Sans Devanagari',Arial,sans-serif";

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function dayIst(epochS: number): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' }).format(
    new Date(epochS * 1000),
  );
}

/** Squeeze a L/M/H string into at most `max` cells, keeping the worst level in each cell. */
export function squeezeLevels(levels: string, max = 30): string {
  if (levels.length <= max) return levels;
  const rank = { L: 0, M: 1, H: 2 } as Record<string, number>;
  let out = '';
  for (let i = 0; i < max; i++) {
    const part = levels.slice(Math.floor((i * levels.length) / max), Math.floor(((i + 1) * levels.length) / max));
    out += [...part].reduce((a, b) => ((rank[b] ?? 0) > (rank[a] ?? 0) ? b : a), 'L');
  }
  return out;
}

function strip(levels: string | undefined): string {
  if (!levels) return '';
  const cells = squeezeLevels(levels);
  const colour = (l: string) => (l === 'H' ? C.high : l === 'M' ? C.medium : C.lowSoft);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:2px 0"><tr>${[...cells]
    .map((l) => `<td style="background:${colour(l)};height:10px;border-radius:2px;font-size:0;line-height:0">&nbsp;</td>`)
    .join('')}</tr></table>`;
}

function statBox(label: string, km: number, highKm: number | undefined, colour: string, levels?: string) {
  const sub = km === 0 ? 'no fog risk on the way' : `in fog risk${highKm ? ` (${highKm} km high)` : ''}`;
  return `<td width="48%" valign="top" style="padding:14px;background:#f8fafc;border-radius:12px">
  <div style="font-size:12px;color:${C.muted}">${label}</div>
  <div style="font-size:26px;font-weight:800;color:${colour};margin:2px 0">${km} km</div>
  <div style="font-size:12px;color:${C.muted};margin-bottom:10px">${sub}</div>
  ${strip(levels)}
</td>`;
}

export function renderTripEmail(
  trip: Trip,
  check: CheckSummary,
  prev: CheckSummary | null,
  changed: boolean,
  appUrl: string,
  apiUrl?: string,
) {
  const from = trip.from.name;
  const to = trip.to.name;
  const leave = formatIst(check.bestStartS);
  const plannedS = check.plannedStartS ?? trip.plannedStartS;
  const sameAsPlan = check.bestStartS === plannedS;
  const link = `${appUrl.replace(/\/$/, '')}/?trip=${encodeURIComponent(trip.id)}`;
  const stopLink = `${link}#stop`;

  const subject = changed
    ? `Fog update: now leave at ${leave} · ${from} → ${to}`
    : `Still best: leave at ${leave} · ${from} → ${to}`;
  const preheader = check.answerEn.split('. ')[0] ?? '';

  const pill = changed
    ? `<span style="background:#fef3c7;color:#92400e;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:600">Advice changed</span>`
    : `<span style="background:#dcfce7;color:#166534;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:600">No big change</span>`;
  const was =
    changed && prev && prev.bestStartS !== check.bestStartS
      ? `<div style="font-size:13px;color:${C.muted};margin-top:4px">Earlier we said ${formatIst(prev.bestStartS)}.</div>`
      : '';
  const sub = sameAsPlan
    ? `${dayIst(check.bestStartS)} · your planned time is the best one`
    : `${dayIst(check.bestStartS)} · instead of ${formatIst(plannedS)}`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.ink}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">

<tr><td style="background:${C.ink};border-radius:16px 16px 0 0;padding:18px 24px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td style="color:#fff;font-size:20px;font-weight:800;letter-spacing:-0.3px">❄ WinterWise</td>
    <td align="right" style="color:#94a3b8;font-size:12px">Fog check · ${dayIst(check.checkedAtS)}, ${formatIst(check.checkedAtS)}</td>
  </tr></table>
</td></tr>

<tr><td style="background:#fff;padding:24px;border-left:1px solid ${C.line};border-right:1px solid ${C.line}">
  <div>${pill}</div>
  <div style="font-size:14px;color:${C.muted};margin-top:14px">${esc(from)} → ${esc(to)}${check.distanceKm ? ` · ${check.distanceKm} km` : ''}</div>
  <div style="font-size:34px;font-weight:800;letter-spacing:-0.8px;margin-top:2px">Leave at ${leave}</div>
  <div style="font-size:14px;color:${C.muted}">${sub}</div>
  ${was}

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px"><tr>
    ${statBox(`Your plan · ${formatIst(plannedS)}`, check.plannedFogKm, check.plannedHighKm, check.plannedFogKm ? C.high : C.low, check.plannedLevels)}
    <td width="12" style="font-size:0">&nbsp;</td>
    ${statBox(`Best · ${leave}`, check.bestFogKm, check.bestHighKm, check.bestFogKm ? C.medium : C.low, check.bestLevels)}
  </tr></table>
  <div style="font-size:11px;color:${C.muted};margin-top:8px">
    Road from ${esc(from)} (left) to ${esc(to)} (right):
    <span style="color:${C.high}">■</span> high &nbsp;<span style="color:${C.medium}">■</span> medium &nbsp;<span style="color:${C.low}">■</span> low fog risk
  </div>

  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px"><tr>
    <td style="background:${C.ink};border-radius:10px"><a href="${link}" style="display:inline-block;padding:12px 20px;color:#fff;text-decoration:none;font-weight:700;font-size:15px">See the fog map →</a></td>
  </tr></table>

  <p style="font-size:15px;line-height:1.55;margin:18px 0 0">${esc(check.answerEn)}</p>
  <p lang="hi" style="font-size:15px;line-height:1.7;margin:14px 0 0;padding-top:14px;border-top:1px solid ${C.line}">${esc(check.answerHi)}</p>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px"><tr><td style="background:#f8fafc;border-radius:12px;padding:14px 16px;font-size:13px;line-height:1.6;color:#334155">
    <b>If you must drive in fog</b><br>
    Low beam and fog lamps, never high beam · Keep a long gap and follow the left edge line · Slow down before the fog, not inside it · If you stop, get fully off the road and switch on hazard lights.
  </td></tr></table>
</td></tr>

<tr><td style="background:#fff;border:1px solid ${C.line};border-top:0;border-radius:0 0 16px 16px;padding:16px 24px;font-size:12px;line-height:1.6;color:${C.muted}">
  WinterWise is a guide, not a guarantee: fog can form faster than any forecast.<br>
  You get this because you asked us to re-check this trip. At most two emails per trip; the trip and your email are deleted two days after you travel.
  <a href="${stopLink}" style="color:${C.muted}">Stop emails for this trip</a>.
</td></tr>

</table></td></tr></table></body></html>`;

  const text = [
    changed ? 'Fog advice changed.' : 'No big change in the fog advice.',
    `${from} → ${to}: leave at ${leave} (${sub}).`,
    `Your plan (${formatIst(plannedS)}): ${check.plannedFogKm} km in fog risk. Best (${leave}): ${check.bestFogKm} km.`,
    '',
    check.answerEn,
    '',
    check.answerHi,
    '',
    `See the fog map: ${link}`,
    `Stop emails for this trip: ${stopLink}`,
    '',
    'WinterWise is a guide, not a guarantee. Drive slowly in fog.',
  ].join('\n');

  const headers: Record<string, string> = {};
  if (apiUrl) {
    headers['List-Unsubscribe'] = `<${apiUrl.replace(/\/$/, '')}/trips/${encodeURIComponent(trip.id)}/stop>`;
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }
  return { subject, text, html, headers };
}
