/** Warn other people about a road report: share sheet on phones, WhatsApp on desktop. */
import type { Report } from './api';
import { timeIst } from './format';
import { placeName } from './position';
import { shareToFamily } from './share';

const KIND = {
  fog: { en: 'Thick fog', hi: 'घना कोहरा' },
  accident: { en: 'Accident', hi: 'दुर्घटना' },
  blocked: { en: 'Road blocked', hi: 'रास्ता बंद' },
} as const;

/** Link that opens the app on the map at the report. */
export function alertLink(r: Pick<Report, 'lat' | 'lon'>): string {
  return `${window.location.origin}/?near=${r.lat.toFixed(4)},${r.lon.toFixed(4)}`;
}

export function alertText(r: Report, lang: 'en' | 'hi'): string {
  const where = placeName(r.lat, r.lon, lang);
  const kind = KIND[r.kind][lang];
  const note = r.note ? ` "${r.note}"` : '';
  if (lang === 'hi') {
    return `⚠ ${kind}${where ? ` – ${where} के पास` : ''}, ${timeIst(r.createdAtS)} पर ड्राइवर ने बताया।${note}\nधीरे चलें, लो बीम रखें। नक्शे पर देखें: ${alertLink(r)}\n(WinterWise)`;
  }
  return `⚠ ${kind}${where ? ` near ${where}` : ''}, reported by a driver at ${timeIst(r.createdAtS)}.${note}\nDrive slow, low beam. See it on the map: ${alertLink(r)}\n(WinterWise)`;
}

export function shareAlert(r: Report, lang: 'en' | 'hi'): Promise<void> {
  return shareToFamily(alertText(r, lang));
}

/** Read "?near=lat,lon" from the address bar. */
export function nearFromUrl(): { lat: number; lon: number } | null {
  const v = new URLSearchParams(window.location.search).get('near');
  const m = v?.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  return lat > 6 && lat < 37.5 && lon > 68 && lon < 98 ? { lat, lon } : null;
}

/** Say something out loud (drive mode). Uses the phone's own voice, works offline. */
export function speak(text: string, lang: 'en' | 'hi') {
  try {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    window.speechSynthesis.speak(u);
  } catch {
    /* no voice: the screen still shows it */
  }
}
