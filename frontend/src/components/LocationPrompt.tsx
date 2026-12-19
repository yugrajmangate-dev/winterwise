type Lang = 'en' | 'hi';

/** Asked once. The browser shows its own permission box; after "Allow" we never ask again. */
export default function LocationPrompt({ lang, onAllow, onDismiss }: { lang: Lang; onAllow: () => void; onDismiss: () => void }) {
  const hi = lang === 'hi';
  return (
    <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="text-sm font-semibold text-cyan-100">{hi ? 'अपनी लोकेशन इस्तेमाल करें?' : 'Use your location?'}</div>
        <p className="mt-0.5 text-xs text-slate-300">
          {hi
            ? 'यात्रा आपकी जगह से शुरू होगी और आपके आस-पास की कोहरा/दुर्घटना रिपोर्ट दिखेंगी। लोकेशन आपके फ़ोन पर ही रहती है; केवल आपके भेजे रिपोर्ट में जाती है।'
            : 'Trips start from where you are, and you see fog and accident reports around you. Your location stays on your device; it is only sent inside a report you choose to send.'}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <button type="button" onClick={onAllow} className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer">
          {hi ? 'अनुमति दें' : 'Allow'}
        </button>
        <button type="button" onClick={onDismiss} className="rounded-xl px-3 py-2 text-sm text-slate-300 hover:text-white cursor-pointer">
          {hi ? 'अभी नहीं' : 'Not now'}
        </button>
      </div>
    </div>
  );
}
