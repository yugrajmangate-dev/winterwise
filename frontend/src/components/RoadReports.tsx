import { useState } from 'react';
import { sendReport, type PlanResponse, type Report, type ReportKind } from '../lib/api';
import { timeIst } from '../lib/format';
import { shareAlert } from '../lib/alerts';
import { locateOnce, placeName, routeProgress } from '../lib/position';

type Lang = 'en' | 'hi';

export const KIND_META: Record<ReportKind, { icon: string; en: string; hi: string }> = {
  fog: { icon: '🌫', en: 'Thick fog', hi: 'घना कोहरा' },
  accident: { icon: '⚠', en: 'Accident', hi: 'दुर्घटना' },
  blocked: { icon: '⛔', en: 'Road blocked', hi: 'रास्ता बंद' },
};

interface Props {
  plan: PlanResponse | null;
  reports: Report[];
  lang: Lang;
  onSent: (r: Report) => void;
}

/** Drivers tell each other what they see. Reports are anonymous and disappear after 6 hours. */
export default function RoadReports({ plan, reports, lang, onSent }: Props) {
  const hi = lang === 'hi';
  const [kind, setKind] = useState<ReportKind>('fog');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sent, setSent] = useState<Report | null>(null);

  async function report() {
    setBusy(true);
    setMsg(null);
    try {
      const fix = await locateOnce();
      const r = await sendReport({ lat: fix.lat, lon: fix.lon, kind, note: note.trim() });
      onSent(r);
      setSent(r);
      setNote('');
      setMsg({ ok: true, text: hi ? 'धन्यवाद! आपकी रिपोर्ट 6 घंटे तक दिखेगी।' : 'Thanks! Your report shows for 6 hours.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const ageMin = (r: Report) => Math.max(0, Math.round((Date.now() / 1000 - r.createdAtS) / 60));

  return (
    <div className="ww-card rounded-2xl p-5">
      <h3 className="text-sm font-semibold text-white">{hi ? 'ड्राइवरों की रिपोर्ट' : 'Driver reports'}</h3>
      <p className="mt-0.5 text-xs text-slate-400">
        {hi
          ? 'पिछले 6 घंटे में इस मार्ग या आपके आस-पास ड्राइवरों ने क्या देखा। बिना नाम के। आपकी रिपोर्ट इस रास्ते के हर WinterWise यूज़र को दिखती है।'
          : 'What drivers on this route or around you saw in the last 6 hours. Anonymous. Your report shows to every WinterWise user on this road.'}
      </p>

      {reports.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">{hi ? 'अभी कोई रिपोर्ट नहीं।' : 'No reports right now.'}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {reports.map((r) => {
            const m = KIND_META[r.kind];
            const at = plan ? routeProgress(plan, r.lat, r.lon) : null;
            const where = placeName(r.lat, r.lon, lang);
            return (
              <li key={r.id} className="flex items-start gap-2.5 rounded-xl border border-slate-700/60 bg-slate-900/60 px-3 py-2 text-sm">
                <span aria-hidden="true">{m.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-100">
                    {hi ? m.hi : m.en}
                    {where && <span className="font-normal text-slate-300"> · {hi ? `${where} के पास` : `near ${where}`}</span>}
                    {at && at.offKm <= 5 && (
                      <span className="font-normal text-slate-400"> · {hi ? `मार्ग पर ${Math.round(at.km)} किमी` : `km ${Math.round(at.km)} of route`}</span>
                    )}
                  </div>
                  {r.note && <div className="break-words text-slate-300">{r.note}</div>}
                  <div className="text-[11px] text-slate-500">
                    {timeIst(r.createdAtS)} · {hi ? `${ageMin(r)} मिनट पहले` : `${ageMin(r)} min ago`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void shareAlert(r, lang)}
                  className="shrink-0 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-cyan-200 ring-1 ring-slate-600 hover:bg-slate-700 cursor-pointer"
                >
                  {hi ? 'शेयर' : 'Share'}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 border-t border-slate-800 pt-4">
        <div className="text-xs font-semibold text-slate-300">{hi ? 'आप जहाँ हैं वहाँ की रिपोर्ट करें' : 'Report where you are'}</div>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup">
          {(Object.keys(KIND_META) as ReportKind[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition cursor-pointer ${
                kind === k ? 'bg-cyan-500/20 text-cyan-100 ring-cyan-400/60' : 'bg-slate-900/70 text-slate-300 ring-slate-700'
              }`}
            >
              {KIND_META[k].icon} {hi ? KIND_META[k].hi : KIND_META[k].en}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 80))}
            maxLength={80}
            placeholder={hi ? 'छोटा नोट (वैकल्पिक)' : 'Short note (optional)'}
            className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={report}
            disabled={busy}
            className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-60 cursor-pointer"
          >
            {busy ? (hi ? 'भेज रहे हैं…' : 'Sending…') : hi ? 'मेरी लोकेशन से भेजें' : 'Send with my location'}
          </button>
        </div>
        {msg && <p className={`mt-2 text-xs ${msg.ok ? 'text-emerald-300' : 'text-amber-300'}`}>{msg.text}</p>}
        {sent && msg?.ok && (
          <button
            type="button"
            onClick={() => void shareAlert(sent, lang)}
            className="mt-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            {hi ? 'WhatsApp पर दूसरों को सावधान करें' : 'Warn friends and family on WhatsApp'}
          </button>
        )}
        <p className="mt-2 text-[11px] text-slate-500">
          {hi ? 'गाड़ी चलाते समय फ़ोन न चलाएँ; सवारी से भेजवाएँ या रुककर भेजें।' : 'Do not use the phone while driving; ask a passenger or stop first.'}
        </p>
      </div>
    </div>
  );
}
