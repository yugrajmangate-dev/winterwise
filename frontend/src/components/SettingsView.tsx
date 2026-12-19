import type { Lang, UserSettings } from '../lib/storage';
import { IconTrash } from './Icons';

interface Props {
  settings: UserSettings;
  onUpdate: (next: UserSettings) => void;
  savedCount: number;
  onClearSaved: () => void;
  routeSource?: string;
}

export default function SettingsView({ settings, onUpdate, savedCount, onClearSaved, routeSource }: Props) {
  const lang = settings.defaultLang;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* Preferences card */}
      <section className="ww-card rounded-2xl p-5 space-y-5">
        <div>
          <h3 className="text-base font-bold text-white">
            {lang === 'hi' ? 'ऐप प्राथमिकताएँ' : 'Preferences'}
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {lang === 'hi' ? 'ये सेटिंग्स केवल आपके ब्राउज़र में सहेजी जाती हैं।' : 'Stored locally in your browser.'}
          </p>
        </div>

        {/* Language */}
        <div className="flex items-center justify-between gap-4 border-t border-slate-400/12 pt-4">
          <div>
            <div className="text-sm font-semibold text-slate-100">
              {lang === 'hi' ? 'भाषा (Language)' : 'Interface Language'}
            </div>
            <div className="text-xs text-slate-400">
              {lang === 'hi' ? 'डैशबोर्ड, सुझाव और कैलेंडर की भाषा।' : 'Applies across dashboard, recommendations & calendar export.'}
            </div>
          </div>
          <div className="inline-flex rounded-lg bg-slate-950/80 p-0.5 ring-1 ring-slate-400/15 shrink-0">
            {(['en', 'hi'] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => onUpdate({ ...settings, defaultLang: l })}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  settings.defaultLang === l ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {l === 'en' ? 'English' : 'हिंदी'}
              </button>
            ))}
          </div>
        </div>

        {/* Auto-expand safety checklist */}
        <label className="flex items-center justify-between gap-4 border-t border-slate-400/12 pt-4 cursor-pointer">
          <div>
            <div className="text-sm font-semibold text-slate-100">
              {lang === 'hi' ? 'उच्च कोहरे में सुरक्षा गाइड स्वतः खोलें' : 'Auto-expand safety checklist'}
            </div>
            <div className="text-xs text-slate-400">
              {lang === 'hi'
                ? 'जब चुने गए समय पर उच्च जोखिम हो तो सुरक्षा निर्देश खुले दिखाएँ।'
                : 'Automatically open driving safety tips when high fog risk is present.'}
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoExpandSafety}
            onChange={(e) => onUpdate({ ...settings, autoExpandSafety: e.target.checked })}
            className="h-4 w-4 accent-cyan-400 cursor-pointer shrink-0"
          />
        </label>

        {/* Compact sidebar */}
        <label className="flex items-center justify-between gap-4 border-t border-slate-400/12 pt-4 cursor-pointer">
          <div>
            <div className="text-sm font-semibold text-slate-100">
              {lang === 'hi' ? 'डेस्कटॉप साइडबार समेटे रखें' : 'Compact sidebar on desktop'}
            </div>
            <div className="text-xs text-slate-400">
              {lang === 'hi' ? 'मानचित्र के लिए अधिक स्थान।' : 'Gives extra horizontal room to the map and charts.'}
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.sidebarCollapsed}
            onChange={(e) => onUpdate({ ...settings, sidebarCollapsed: e.target.checked })}
            className="h-4 w-4 accent-cyan-400 cursor-pointer shrink-0"
          />
        </label>

        {/* Clear local history */}
        <div className="flex items-center justify-between gap-4 border-t border-slate-400/12 pt-4">
          <div>
            <div className="text-sm font-semibold text-slate-100">
              {lang === 'hi' ? 'स्थानीय सहेजी यात्रा सूची' : 'Local saved trips list'}
            </div>
            <div className="text-xs text-slate-400">
              {savedCount}{' '}
              {lang === 'hi' ? 'यात्रा इस ब्राउज़र में सूचीबद्ध है।' : 'trip reference(s) cached in this browser.'}
            </div>
          </div>
          <button
            type="button"
            disabled={savedCount === 0}
            onClick={onClearSaved}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <IconTrash className="h-3.5 w-3.5" />
            {lang === 'hi' ? 'साफ़ करें' : 'Clear'}
          </button>
        </div>
      </section>

      {/* Data sources & transparency */}
      <section className="ww-card rounded-2xl p-5 space-y-3">
        <h3 className="text-base font-bold text-white">
          {lang === 'hi' ? 'डेटा स्रोत और पारदर्शिता' : 'Data Sources & Transparency'}
        </h3>
        <p className="text-xs leading-relaxed text-slate-400">
          {lang === 'hi'
            ? 'कोहरा जोखिम नमी, तापमान, ओस बिंदु और हवा के पूर्वानुमान तथा लाइव एयरपोर्ट रिपोर्ट से निकाला जाता है। यह एक मार्गदर्शक है, गारंटी नहीं।'
            : 'WinterWise computes fog risk from forecast humidity, temperature, dew-point spread, wind, and time of night, cross-checked against live airport METAR reports. It is a driving guide, never a guarantee of safety.'}
        </p>

        <ul className="space-y-2 pt-2 text-xs">
          {[
            { name: lang === 'hi' ? 'मौसम और हवा की गुणवत्ता' : 'Weather & Air Quality', src: 'Open-Meteo (CC BY 4.0)' },
            { name: lang === 'hi' ? 'लाइव एयरपोर्ट रिपोर्ट' : 'Live Airport Reports', src: 'aviationweather.gov METAR' },
            { name: lang === 'hi' ? 'सैटेलाइट तस्वीरें' : 'Satellite Imagery', src: 'NASA GIBS · NOAA-20 VIIRS' },
            { name: lang === 'hi' ? 'सड़क मार्ग' : 'Driving Routes', src: routeSource ?? 'Amazon Location Service / OSRM' },
            { name: lang === 'hi' ? 'नक्शा' : 'Map Basemap', src: 'OpenFreeMap · © OpenStreetMap contributors' },
          ].map((item) => (
            <li
              key={item.name}
              className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/60 border border-slate-400/10 px-3.5 py-2.5"
            >
              <span className="text-slate-400">{item.name}</span>
              <span className="font-semibold text-cyan-200 text-right">{item.src}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
