import {
  IconBookmark,
  IconChevronLeft,
  IconChevronRight,
  IconCloudFog,
  IconMap,
  IconOverview,
  IconPlane,
  IconRoute,
  IconSettings,
  IconShield,
  IconX,
  LogoMark,
} from './Icons';
import type { Lang } from '../lib/storage';

export type NavSection = 'overview' | 'planner' | 'weather' | 'map' | 'airports' | 'safety' | 'trips' | 'settings';

export const NAV_ITEMS: {
  id: NavSection;
  label: { en: string; hi: string };
  icon: typeof IconOverview;
}[] = [
  { id: 'overview', label: { en: 'Overview', hi: 'अवलोकन' }, icon: IconOverview },
  { id: 'planner', label: { en: 'Smart Route Planner', hi: 'स्मार्ट रूट प्लानर' }, icon: IconRoute },
  { id: 'weather', label: { en: 'Weather Intelligence', hi: 'मौसम जानकारी' }, icon: IconCloudFog },
  { id: 'map', label: { en: 'Fog Risk Map', hi: 'कोहरा जोखिम मानचित्र' }, icon: IconMap },
  { id: 'airports', label: { en: 'Airport Visibility', hi: 'एयरपोर्ट दृश्यता' }, icon: IconPlane },
  { id: 'safety', label: { en: 'Travel Safety Center', hi: 'यात्रा सुरक्षा केंद्र' }, icon: IconShield },
  { id: 'trips', label: { en: 'My Journeys', hi: 'मेरी यात्राएँ' }, icon: IconBookmark },
  { id: 'settings', label: { en: 'Settings', hi: 'सेटिंग्स' }, icon: IconSettings },
];

interface Props {
  active: NavSection;
  onSelect: (id: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  lang: Lang;
  savedCount: number;
  foggyAirports: number;
}

export default function Sidebar({
  active,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  lang,
  savedCount,
  foggyAirports,
}: Props) {
  const handleSelect = (id: NavSection) => {
    onSelect(id);
    onCloseMobile();
  };

  const renderContent = (isMobile: boolean) => {
    const narrow = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-[#071021]/95 border-r border-slate-400/12 backdrop-blur-xl">
        {/* Brand Header */}
        <div className={`flex items-center ${narrow ? 'justify-center px-2' : 'justify-between px-4'} h-16 border-b border-slate-400/12 shrink-0`}>
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            className="flex items-center gap-2.5 text-left group cursor-pointer min-w-0"
          >
            <LogoMark className="h-8 w-8 shrink-0 transition-transform group-hover:scale-105" />
            {!narrow && (
              <div className="min-w-0">
                <div className="text-[15px] font-extrabold tracking-tight text-white leading-none">
                  Winter<span className="text-cyan-400">Wise</span>
                </div>
                <div className="mt-1 text-[10px] font-medium uppercase tracking-widest text-slate-400 truncate">
                  {lang === 'hi' ? 'हाईवे कोहरा गाइड' : 'Fog Intelligence'}
                </div>
              </div>
            )}
          </button>
          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <IconX className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4" aria-label="Main navigation">
          {!narrow && (
            <div className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              {lang === 'hi' ? 'नेविगेशन' : 'Navigation'}
            </div>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            const badge =
              item.id === 'trips' && savedCount > 0
                ? { value: String(savedCount), cls: 'bg-cyan-500/20 text-cyan-300' }
                : item.id === 'airports' && foggyAirports > 0
                  ? { value: `${foggyAirports}!`, cls: 'bg-red-500/20 text-red-300' }
                  : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={narrow ? item.label[lang] : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative flex w-full items-center ${
                  narrow ? 'justify-center px-0' : 'px-3'
                } gap-3 rounded-xl py-2.5 text-sm font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-cyan-500/18 to-sky-500/6 text-white ring-1 ring-cyan-400/25 shadow-[0_0_20px_-8px_rgba(34,211,238,0.45)]'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                }`}
              >
                {isActive && (
                  <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-cyan-400" />
                )}
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                    isActive ? 'text-cyan-400' : 'text-slate-400 group-hover:text-cyan-300'
                  }`}
                />
                {!narrow && (
                  <>
                    <span className="truncate flex-1 text-left">{item.label[lang]}</span>
                    {badge && (
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${badge.cls}`}>
                        {badge.value}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Status & Collapse Toggle */}
        <div className="border-t border-slate-400/12 p-3 shrink-0 space-y-2">
          {!narrow && (
            <div className="rounded-xl bg-slate-900/80 border border-slate-400/10 px-3 py-2.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-300">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                {lang === 'hi' ? 'लाइव डेटा कनेक्टेड' : 'Live Forecast Ready'}
              </div>
              <p className="mt-1 text-[10px] leading-snug text-slate-400">
                Open-Meteo · METAR · NASA VIIRS
              </p>
            </div>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`flex w-full items-center ${
                narrow ? 'justify-center' : 'justify-between px-3'
              } rounded-xl border border-slate-400/12 bg-slate-900/50 py-2 text-xs font-medium text-slate-400 transition hover:border-cyan-400/30 hover:text-white cursor-pointer`}
            >
              {!narrow && <span>{lang === 'hi' ? 'साइडबार समेटें' : 'Collapse'}</span>}
              {collapsed ? <IconChevronRight className="h-4 w-4" /> : <IconChevronLeft className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-[width] duration-200 ease-out h-full ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button
            type="button"
            aria-label="Close menu backdrop"
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
