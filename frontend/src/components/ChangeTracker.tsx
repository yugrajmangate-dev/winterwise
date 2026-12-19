import { dayIst, timeIst } from '../lib/format';
import { compareChecks } from '../lib/journeys';
import type { Lang, RouteCheck } from '../lib/storage';

interface Props {
  current: RouteCheck;
  previous: RouteCheck | null;
  lang: Lang;
}

/** "What changed since you last checked this trip": only real differences, nothing when there is no earlier check. */
export default function ChangeTracker({ current, previous, lang }: Props) {
  const hi = lang === 'hi';
  const updated = (
    <p className="text-[11px] text-slate-400">
      {hi ? 'पूर्वानुमान अपडेट: ' : 'Forecast updated '}
      <span className="font-semibold text-slate-200">
        {timeIst(current.checkedAtS)}, {dayIst(current.checkedAtS)}
      </span>
    </p>
  );

  if (!previous || previous.checkedAtS >= current.checkedAtS) {
    return (
      <section className="ww-card rounded-2xl p-4">
        <h3 className="text-sm font-bold text-white">{hi ? 'पूर्वानुमान में बदलाव' : 'Forecast changes'}</h3>
        <p className="mt-1 text-xs text-slate-400">
          {hi
            ? 'इस यात्रा की यह पहली जाँच है। बाद में फिर से जाँचने पर यहाँ बदलाव दिखेंगे।'
            : 'First check for this trip. Check again later and real changes will show here.'}
        </p>
        <div className="mt-2">{updated}</div>
      </section>
    );
  }

  const changes = compareChecks(previous, current, timeIst);
  const riskier = changes.some((c) => c.worse);

  return (
    <section className={`ww-card rounded-2xl p-4 ${riskier ? 'border border-red-500/40' : ''}`} aria-live="polite">
      {riskier && (
        <div className="mb-3 rounded-xl bg-red-500/15 px-3 py-2 text-sm font-bold text-red-200 ring-1 ring-red-400/35">
          ⚠ {hi ? 'पिछली जाँच से अब ज़्यादा जोखिम है' : 'Riskier now than at your last check'}
        </div>
      )}
      <h3 className="text-sm font-bold text-white">
        {hi ? 'पिछली जाँच के बाद से' : 'Since your last check at'}{' '}
        <span className="text-cyan-300">
          {timeIst(previous.checkedAtS)}, {dayIst(previous.checkedAtS)}
        </span>
      </h3>
      {changes.length === 0 ? (
        <p className="mt-1 text-xs text-emerald-300">
          {hi ? 'कोई बड़ा बदलाव नहीं। सलाह वही है।' : 'No big change. The advice still stands.'}
        </p>
      ) : (
        <ul className="mt-2 space-y-1">
          {changes.map((c) => (
            <li key={c.en} className={`text-xs ${c.worse ? 'text-red-200' : 'text-slate-200'}`}>
              {c.worse ? '▲ ' : '• '}
              {hi ? c.hi : c.en}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2">{updated}</div>
    </section>
  );
}
