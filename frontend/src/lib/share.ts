import type { PlanResponse } from './api';
import { dayIst, timeIst } from './format';

/** Link that reopens this exact plan: the saved trip if there is one, else the site. */
export function tripLink(tripId?: string | null): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return tripId ? `${base}?trip=${encodeURIComponent(tripId)}` : base;
}

export function shareText(plan: PlanResponse, lang: 'en' | 'hi', link: string): string {
  const { best } = plan.result;
  const head =
    lang === 'hi'
      ? `🚗 ${plan.from.name} → ${plan.to.name}: ${dayIst(best.startS)}, ${timeIst(best.startS)} बजे निकलें (कोहरे से बचने के लिए)।`
      : `🚗 ${plan.from.name} → ${plan.to.name}: leave ${dayIst(best.startS)} at ${timeIst(best.startS)} to avoid fog.`;
  return `${head}\n\n${plan.answer[lang]}\n\n${link}`;
}

/** Share via the phone's share sheet when available, else WhatsApp web. */
export async function shareToFamily(text: string): Promise<void> {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // the user closed the share sheet
      /* unsupported: fall through to WhatsApp */
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

const icsTime = (s: number) => new Date(s * 1000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsEsc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');

/** A calendar event at the best start time, with a reminder 1 hour before. */
export function calendarFile(plan: PlanResponse, link: string, lang: 'en' | 'hi' = 'en'): string {
  const { best } = plan.result;
  const summary = lang === 'hi' ? `${plan.to.name} के लिए प्रस्थान (WinterWise)` : `Leave for ${plan.to.name} (WinterWise)`;
  const alarmDesc =
    lang === 'hi' ? `निकलने से पहले कोहरा फिर से जाँचें: ${link}` : `Check the fog again before leaving: ${link}`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WinterWise//EN',
    'BEGIN:VEVENT',
    `UID:${best.startS}-${plan.from.name}-${plan.to.name}@winterwise`.replace(/\s/g, ''),
    `DTSTAMP:${icsTime(Math.floor(Date.now() / 1000))}`,
    `DTSTART:${icsTime(best.startS)}`,
    `DTEND:${icsTime(best.arriveS)}`,
    `SUMMARY:${icsEsc(summary)}`,
    `DESCRIPTION:${icsEsc(`${plan.answer[lang]}\n\n${link}`)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT1H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEsc(alarmDesc)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadCalendar(plan: PlanResponse, link: string, lang: 'en' | 'hi' = 'en'): void {
  const blob = new Blob([calendarFile(plan, link, lang)], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `winterwise-${plan.to.name.toLowerCase().replace(/\W+/g, '-')}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Direct Google Calendar event creation link using the recommended departure time. */
export function googleCalendarUrl(plan: PlanResponse, link: string, lang: 'en' | 'hi' = 'en'): string {
  const { best } = plan.result;
  const title = lang === 'hi' ? `${plan.to.name} के लिए प्रस्थान (WinterWise)` : `Leave for ${plan.to.name} (WinterWise)`;
  const details = `${plan.answer[lang]}\n\n${link}`;
  const dates = `${icsTime(best.startS)}/${icsTime(best.arriveS)}`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates,
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
