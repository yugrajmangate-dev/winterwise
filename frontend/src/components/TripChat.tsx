import { useEffect, useRef, useState } from 'react';
import { askTrip, type ChatTurn, type PlanResponse, type Report } from '../lib/api';
import { chatContext } from '../lib/chatContext';

type Lang = 'en' | 'hi';

const SUGGEST: Record<Lang, string[]> = {
  en: ['When is the safest time to leave?', 'Where is the fog worst?', 'Is it okay to leave at 6 AM?', 'Tips for driving in fog'],
  hi: ['निकलने का सबसे सुरक्षित समय क्या है?', 'सबसे ज़्यादा कोहरा कहाँ है?', 'सुबह 6 बजे निकलना ठीक है?', 'कोहरे में गाड़ी चलाने के टिप्स'],
};

export default function TripChat({ plan, reports, selected, lang }: {
  plan: PlanResponse | null; reports: Report[]; selected: number; lang: Lang;
}) {
  const hi = lang === 'hi';
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [turns, busy, open]);

  async function ask(q: string) {
    q = q.trim();
    if (!q || busy) return;
    setErr(null);
    const history = turns.slice(-6);
    setTurns((t) => [...t, { role: 'user', text: q }]);
    setText('');
    setBusy(true);
    try {
      const reply = await askTrip(q, lang, chatContext(plan, reports, selected), history);
      setTurns((t) => [...t, { role: 'model', text: reply }]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/30 hover:bg-cyan-400"
      >
        <span aria-hidden>💬</span> {hi ? 'यात्रा के बारे में पूछें' : 'Ask about your trip'}
      </button>
    );

  return (
    <div className="fixed inset-x-2 bottom-2 z-40 flex max-h-[75vh] flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-white">{hi ? 'WinterWise सहायक' : 'WinterWise assistant'}</p>
          <p className="text-xs text-slate-400">
            {plan
              ? hi ? `${plan.from.name} → ${plan.to.name} के प्लान से जवाब` : `Answers from your ${plan.from.name} → ${plan.to.name} plan`
              : hi ? 'पहले रूट प्लान करें, तब सटीक जवाब मिलेंगे' : 'Plan a route first for exact answers'}
          </p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label={hi ? 'बंद करें' : 'Close'} className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-800 hover:text-white">✕</button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
        {turns.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGEST[lang].map((s) => (
              <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-cyan-500 hover:text-white">
                {s}
              </button>
            ))}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={t.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <p className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 ${t.role === 'user' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-100'}`}>
              {t.text}
            </p>
          </div>
        ))}
        {busy && <p className="text-xs text-slate-400">{hi ? 'सोच रहा है…' : 'Thinking…'}</p>}
        {err && <p className="text-xs text-rose-400">{err}</p>}
        <div ref={end} />
      </div>

      <form
        className="flex gap-2 border-t border-slate-800 p-3"
        onSubmit={(e) => { e.preventDefault(); void ask(text); }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder={hi ? 'अपना सवाल लिखें…' : 'Type your question…'}
          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
        />
        <button type="submit" disabled={busy || !text.trim()} className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40">
          {hi ? 'भेजें' : 'Send'}
        </button>
      </form>
      <p className="px-4 pb-2 text-[10px] text-slate-500">
        {hi ? 'AI जवाब गलत हो सकते हैं। आपात स्थिति में 112 पर कॉल करें।' : 'AI answers can be wrong. In an emergency call 112.'}
      </p>
    </div>
  );
}
