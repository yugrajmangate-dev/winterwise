import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Map as MlMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type RasterTileSource,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { AirportReport, PlanResponse, Report, StartOption } from '../lib/api';
import type { Fix } from '../lib/position';
import { KIND_META } from './RoadReports';
import { dayIst, timeIst } from '../lib/format';
import { colorRoute, type Level } from '../lib/routeGeo';

// The bundled build cannot find MapLibre's worker next to itself; point it at the copied file.
setWorkerUrl(workerUrl);

const STYLE = 'https://tiles.openfreemap.org/styles/positron';

/** Map popups are built outside React, so they read the language from here (set on every render). */
let LANG: 'en' | 'hi' = 'en';
const HI: Record<string, string> = {
  'High fog risk': 'उच्च कोहरा जोखिम',
  'Medium fog risk': 'मध्यम कोहरा जोखिम',
  'Low fog risk': 'कम कोहरा जोखिम',
  Distance: 'दूरी',
  'Est. passing': 'पहुँचने का समय',
  'Start option': 'प्रस्थान',
  'Live airport report': 'लाइव एयरपोर्ट रिपोर्ट',
  'Forecast data': 'पूर्वानुमान',
  'Est. arrival': 'अनुमानित आगमन',
  Temperature: 'तापमान',
  Humidity: 'नमी',
  Wind: 'हवा',
  'Fog reported': 'कोहरा रिपोर्ट',
  'No fog': 'कोहरा नहीं',
  Visibility: 'दृश्यता',
  'Fog flag': 'कोहरा',
  Yes: 'हाँ',
  No: 'नहीं',
  Observed: 'समय',
  'Raw METAR': 'पूरी METAR रिपोर्ट',
  'Selected start': 'चुना गया प्रस्थान',
  Clean: 'साफ़',
  Moderate: 'मध्यम',
  Poor: 'खराब',
  Severe: 'बहुत खराब',
  'Fog Legend': 'कोहरा संकेत',
  'Origin / Destination': 'शुरुआत / मंज़िल',
  'Town stops': 'कस्बे',
  'Airport visibility': 'एयरपोर्ट दृश्यता',
  'Show real fog from satellite': 'सैटेलाइट से असली कोहरा देखें',
  'Satellite on': 'सैटेलाइट चालू',
};
const T = (en: string) => (LANG === 'hi' ? (HI[en] ?? en) : en);


const LEVEL_META: Record<Level, { label: string; color: string; pillBg: string; pillText: string; dotRing: string }> = {
  H: {
    label: 'High fog risk',
    color: '#dc2626',
    pillBg: 'rgba(220, 38, 38, 0.12)',
    pillText: '#b91c1c',
    dotRing: '0 0 0 3px rgba(220, 38, 38, 0.25)',
  },
  M: {
    label: 'Medium fog risk',
    color: '#f59e0b',
    pillBg: 'rgba(245, 158, 11, 0.16)',
    pillText: '#b45309',
    dotRing: '0 0 0 3px rgba(245, 158, 11, 0.28)',
  },
  L: {
    label: 'Low fog risk',
    color: '#16a34a',
    pillBg: 'rgba(22, 163, 74, 0.12)',
    pillText: '#15803d',
    dotRing: '0 0 0 3px rgba(22, 163, 74, 0.22)',
  },
};

type Stop = PlanResponse['alongTheWay'][number];

type PopupContext =
  | { kind: 'segment'; segIndex: number; lngLat: [number, number] }
  | { kind: 'town'; stopIndex: number; lngLat: [number, number] }
  | { kind: 'airport'; airportIndex: number; lngLat: [number, number] }
  | { kind: 'endpoint'; role: 'from' | 'to'; lngLat: [number, number] };

interface TownMarkerEntry {
  marker: Marker;
  dot: HTMLSpanElement;
  button: HTMLButtonElement;
  stop: Stop;
  stopIndex: number;
}

/**
 * Latest NOAA-20 VIIRS true-colour image (NASA GIBS, free, no key). The satellite
 * passes over India around 1:30 PM; before 3 PM India time we show yesterday's.
 */
export function satelliteDate(now = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  if (ist.getUTCHours() < 15) ist.setUTCDate(ist.getUTCDate() - 1);
  return ist.toISOString().slice(0, 10);
}

/** The day before an ISO date. */
function dayBefore(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Share (0..1) of a tile that is empty: pure black is where NASA has no picture yet. */
async function emptyShare(url: string): Promise<number> {
  const res = await fetch(url);
  if (!res.ok) return 1;
  const bitmap = await createImageBitmap(await res.blob());
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (!g) return 0;
  g.drawImage(bitmap, 0, 0, 64, 64);
  const px = g.getImageData(0, 0, 64, 64).data;
  let empty = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i]! + px[i + 1]! + px[i + 2]! < 8) empty++;
  return empty / (px.length / 4);
}

/** The 6 zoom-4 tiles that cover the map's allowed area (60–102°E, 4–38°N). */
const REGION_TILES: [number, number][] = [
  [6, 10], [6, 11], [6, 12],
  [7, 10], [7, 11], [7, 12],
];

/**
 * NASA builds a day's picture pass by pass over several hours; until a pass is processed its
 * area is pure black. Use the newest day whose tiles over the whole region are complete
 * (under 2% empty). Falls back to the day before yesterday.
 */
let satDayPromise: Promise<string> | null = null;
export function latestSatelliteDay(): Promise<string> {
  satDayPromise ??= (async () => {
    const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    let day = today;
    for (let i = 0; i < 3; i++) {
      try {
        const shares = await Promise.all(
          REGION_TILES.map(([y, x]) => emptyShare(satTiles(day).replace('{z}/{y}/{x}', `4/${y}/${x}`))),
        );
        if (shares.every((v) => v < 0.02)) return day;
      } catch {
        /* network trouble: try the day before */
      }
      day = dayBefore(day);
    }
    return day;
  })();
  return satDayPromise;
}

const satTiles = (date: string) =>
  `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;

function normalizeLevel(ch: string | undefined): Level {
  return ch === 'H' || ch === 'M' || ch === 'L' ? ch : 'L';
}

function smogBand(pm: number | null): { label: string; bg: string; fg: string } | null {
  if (pm == null) return null;
  if (pm <= 60) return { label: `${T('Clean')} (${pm} µg/m³)`, bg: '#dcfce7', fg: '#166534' };
  if (pm <= 90) return { label: `${T('Moderate')} (${pm} µg/m³)`, bg: '#fef9c3', fg: '#854d0e' };
  if (pm <= 250) return { label: `${T('Poor')} (${pm} µg/m³)`, bg: '#ffedd5', fg: '#9a3412' };
  return { label: `${T('Severe')} (${pm} µg/m³)`, bg: '#fee2e2', fg: '#991b1b' };
}

function hourAtStop(stop: Stop, startS: number): Stop['hours'][number] | null {
  const t = startS + stop.offsetS;
  let best: Stop['hours'][number] | null = null;
  for (const h of stop.hours) {
    if (!best || Math.abs(h.t - t) < Math.abs(best.t - t)) best = h;
  }
  return best;
}

function formatKm(km: number): string {
  return Number.isInteger(km) ? `${km}` : km.toFixed(1);
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createPopupShell(accentColor: string): HTMLDivElement {
  const card = el('div', 'min-w-[215px] max-w-[260px] text-slate-900 font-sans');
  card.style.margin = '-2px -2px 0';
  const bar = el('div', 'h-1 w-full rounded-full mb-2.5');
  bar.style.backgroundColor = accentColor;
  card.appendChild(bar);
  return card;
}

function createBadge(text: string, bg: string, fg: string): HTMLSpanElement {
  const badge = el('span', 'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-tight');
  badge.style.backgroundColor = bg;
  badge.style.color = fg;
  badge.textContent = text;
  return badge;
}

function addDetailRow(parent: HTMLElement, label: string, value: string) {
  const row = el('div', 'flex items-baseline justify-between gap-3 py-0.5 text-xs');
  row.appendChild(el('span', 'text-slate-500 shrink-0', label));
  row.appendChild(el('span', 'font-semibold text-slate-900 text-right tabular-nums', value));
  parent.appendChild(row);
}

function buildSegmentPopup(plan: PlanResponse, option: StartOption, segIndex: number): HTMLElement {
  const points = plan.points;
  const fromPt = points[segIndex];
  const toPt = points[segIndex + 1];
  const level = normalizeLevel(option.levels[segIndex]);
  const meta = LEVEL_META[level];

  const isPlanned = option.startS === plan.result.planned.startS;
  const isBest = option.startS === plan.result.best.startS;
  const exactSeg = isPlanned
    ? plan.result.plannedSegments[segIndex]
    : isBest
      ? plan.result.bestSegments[segIndex]
      : undefined;

  const fromKm = exactSeg?.fromKm ?? fromPt?.km ?? 0;
  const toKm = exactSeg?.toKm ?? toPt?.km ?? fromKm;
  const passingTimeS =
    exactSeg?.timeS ??
    (fromPt && toPt ? option.startS + Math.round((fromPt.offsetS + toPt.offsetS) / 2) : null);

  const card = createPopupShell(meta.color);

  const header = el('div', 'flex items-center justify-between gap-2 mb-2');
  header.appendChild(createBadge(T(meta.label), meta.pillBg, meta.pillText));
  header.appendChild(el('span', 'text-[11px] font-medium text-slate-400 tabular-nums', `Seg ${segIndex + 1}`));
  card.appendChild(header);

  const rows = el('div', 'divide-y divide-slate-100');
  addDetailRow(rows, T('Distance'), `${formatKm(fromKm)} – ${formatKm(toKm)} km`);
  if (passingTimeS != null) {
    addDetailRow(rows, T('Est. passing'), `${timeIst(passingTimeS)} · ${dayIst(passingTimeS)}`);
  }
  addDetailRow(rows, T('Start option'), `${timeIst(option.startS)}`);
  card.appendChild(rows);

  const sourceWrap = el('div', 'mt-2.5 pt-2 border-t border-slate-100');
  const isLive = Boolean(exactSeg?.live);
  const srcRow = el('div', 'flex items-center gap-1.5');
  srcRow.appendChild(
    createBadge(
      isLive ? T('Live airport report') : T('Forecast data'),
      isLive ? 'rgba(6, 182, 212, 0.14)' : 'rgba(15, 23, 42, 0.08)',
      isLive ? '#0e7490' : '#334155',
    ),
  );
  sourceWrap.appendChild(srcRow);
  if (exactSeg?.live) {
    sourceWrap.appendChild(el('p', 'mt-1 text-[11px] leading-snug text-slate-600', exactSeg.live));
  }
  card.appendChild(sourceWrap);

  return card;
}

function buildTownPopup(plan: PlanResponse, option: StartOption, stop: Stop): HTMLElement {
  const level = normalizeLevel(option.levels[Math.min(stop.point, option.levels.length - 1)]);
  const meta = LEVEL_META[level];
  const h = hourAtStop(stop, option.startS);
  const arrivalS = option.startS + stop.offsetS;

  const card = createPopupShell(meta.color);

  const header = el('div', 'flex items-start justify-between gap-2 mb-2');
  const titleWrap = el('div', 'min-w-0');
  titleWrap.appendChild(el('div', 'text-sm font-bold text-slate-900 leading-tight truncate', stop.name));
  titleWrap.appendChild(el('div', 'text-[11px] text-slate-500 tabular-nums', `${formatKm(stop.km)} km mark`));
  header.appendChild(titleWrap);
  header.appendChild(createBadge(level === 'H' ? 'High' : level === 'M' ? 'Medium' : 'Low', meta.pillBg, meta.pillText));
  card.appendChild(header);

  const rows = el('div', 'divide-y divide-slate-100');
  addDetailRow(rows, T('Est. arrival'), `${timeIst(arrivalS)} · ${dayIst(arrivalS)}`);
  if (h) {
    addDetailRow(rows, T('Temperature'), `${h.tempC}°C`);
    addDetailRow(rows, T('Humidity'), `${h.humidity}%`);
    addDetailRow(rows, T('Wind'), `${h.windKmh} km/h`);
  }
  card.appendChild(rows);

  const pm = smogBand(h?.pm25 ?? null);
  if (pm) {
    const smogRow = el('div', 'mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2');
    smogRow.appendChild(el('span', 'text-[11px] text-slate-500', 'PM2.5'));
    smogRow.appendChild(createBadge(pm.label, pm.bg, pm.fg));
    card.appendChild(smogRow);
  }

  return card;
}

function buildAirportPopup(airport: AirportReport): HTMLElement {
  const foggy = airport.fog || (airport.visibilityM ?? 99999) < 1000;
  const accent = foggy ? '#dc2626' : '#0891b2';
  const card = createPopupShell(accent);

  const header = el('div', 'flex items-start justify-between gap-2 mb-2');
  const titleWrap = el('div', 'min-w-0');
  titleWrap.appendChild(el('div', 'text-sm font-bold text-slate-900 leading-tight', airport.name));
  titleWrap.appendChild(el('div', 'text-[11px] font-medium text-cyan-800', `Station: ${airport.station}`));
  header.appendChild(titleWrap);
  header.appendChild(
    createBadge(
      foggy ? T('Fog reported') : T('No fog'),
      foggy ? 'rgba(220, 38, 38, 0.12)' : 'rgba(6, 182, 212, 0.14)',
      foggy ? '#b91c1c' : '#0e7490',
    ),
  );
  card.appendChild(header);

  const visText =
    airport.visibilityM != null
      ? airport.visibilityM >= 10000
        ? '10+ km'
        : `${airport.visibilityM} m`
      : 'Unavailable';

  const rows = el('div', 'divide-y divide-slate-100');
  addDetailRow(rows, T('Visibility'), visText);
  addDetailRow(rows, T('Fog flag'), airport.fog ? T('Yes') : T('No'));
  addDetailRow(rows, T('Observed'), `${timeIst(airport.timeS)} · ${dayIst(airport.timeS)}`);
  card.appendChild(rows);

  if (airport.raw) {
    const rawWrap = el('div', 'mt-2 pt-2 border-t border-slate-100');
    rawWrap.appendChild(el('div', 'text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1', T('Raw METAR')));
    const code = el(
      'code',
      'block rounded-md bg-slate-900 px-2 py-1.5 text-[10px] leading-relaxed text-cyan-200 break-all font-mono',
      airport.raw,
    );
    rawWrap.appendChild(code);
    card.appendChild(rawWrap);
  }

  return card;
}

function buildEndpointPopup(plan: PlanResponse, option: StartOption | null, role: 'from' | 'to'): HTMLElement {
  const spot = role === 'from' ? plan.from : plan.to;
  const accent = role === 'from' ? '#06b6d4' : '#10b981';
  const card = createPopupShell(accent);

  const header = el('div', 'flex items-center justify-between gap-2 mb-1.5');
  header.appendChild(
    createBadge(
      role === 'from' ? 'Origin' : 'Destination',
      role === 'from' ? 'rgba(6, 182, 212, 0.14)' : 'rgba(16, 185, 129, 0.14)',
      role === 'from' ? '#0e7490' : '#047857',
    ),
  );
  card.appendChild(header);

  card.appendChild(el('div', 'text-sm font-bold text-slate-900 leading-tight', spot.name));

  const rows = el('div', 'mt-2 divide-y divide-slate-100');
  if (role === 'from') {
    addDetailRow(rows, T('Distance'), '0 km');
    if (option) addDetailRow(rows, T('Selected start'), `${timeIst(option.startS)} · ${dayIst(option.startS)}`);
  } else {
    addDetailRow(rows, T('Distance'), `${formatKm(Math.round(plan.route.distanceKm))} km`);
    if (option) addDetailRow(rows, T('Est. arrival'), `${timeIst(option.arriveS)} · ${dayIst(option.arriveS)}`);
  }
  card.appendChild(rows);
  return card;
}

function createEndpointMarkerEl(role: 'from' | 'to', name: string): HTMLButtonElement {
  const btn = el(
    'button',
    'group flex items-center gap-1.5 rounded-full bg-slate-900/95 px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg ring-1 ring-white/20 backdrop-blur-sm transition hover:scale-105 cursor-pointer',
  );
  btn.type = 'button';
  btn.setAttribute('aria-label', `${role === 'from' ? 'Origin' : 'Destination'}: ${name}`);

  const dot = el(
    'span',
    `h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/80 ${role === 'from' ? 'bg-cyan-400' : 'bg-emerald-400'}`,
  );
  const label = el('span', 'max-w-[100px] truncate', name);

  btn.appendChild(dot);
  btn.appendChild(label);
  return btn;
}

interface Props {
  plan: PlanResponse | null;
  option: StartOption | null;
  focusAirport?: { station: string; nonce: number } | null;
  lang?: 'en' | 'hi';
  /** Drivers' road reports to pin on the map. */
  reports?: Report[];
  /** Live position in drive mode. */
  me?: Fix | null;
  /** Drive mode: keep the map on the live position. */
  follow?: boolean;
  /** Open on this spot (a shared alert link). */
  focus?: { lat: number; lon: number } | null;
  /** Needs Ctrl/⌘ + scroll (two fingers on phones) to move, for maps inside a scrolling page. */
  cooperative?: boolean;
}

export default function MapView({ plan, option, focusAirport, lang = 'en', reports = [], me = null, follow = false, focus = null, cooperative = true }: Props) {
  LANG = lang;
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const readyRef = useRef(false);
  const planRef = useRef<PlanResponse | null>(plan);
  const optionRef = useRef<StartOption | null>(option);
  const satRef = useRef(false);

  const endpointMarkersRef = useRef<Marker[]>([]);
  const townMarkersRef = useRef<TownMarkerEntry[]>([]);
  const airportMarkersRef = useRef<Marker[]>([]);
  const reportMarkersRef = useRef<Marker[]>([]);
  const meMarkerRef = useRef<Marker | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const activePopupRef = useRef<PopupContext | null>(null);

  const [sat, setSat] = useState(false);
  const [legendOpen, setLegendOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true,
  );
  // Start with a day that is surely complete; the check below may move it to today.
  const [satDay, setSatDay] = useState(() => satelliteDate(new Date(Date.now() - 86400000)));
  const satDayRef = useRef(satDay);

  planRef.current = plan;
  optionRef.current = option;
  satRef.current = sat;

  const closePopup = useCallback(() => {
    popupRef.current?.remove();
    popupRef.current = null;
    activePopupRef.current = null;
  }, []);

  const renderPopup = useCallback((ctx: PopupContext) => {
    const m = mapRef.current;
    const p = planRef.current;
    const opt = optionRef.current;
    if (!m || !p) return;

    let content: HTMLElement | null = null;
    if (ctx.kind === 'segment' && opt) {
      content = buildSegmentPopup(p, opt, ctx.segIndex);
    } else if (ctx.kind === 'town' && opt) {
      const stop = p.alongTheWay[ctx.stopIndex];
      if (stop) content = buildTownPopup(p, opt, stop);
    } else if (ctx.kind === 'airport') {
      const airport = p.airports[ctx.airportIndex];
      if (airport) content = buildAirportPopup(airport);
    } else if (ctx.kind === 'endpoint') {
      content = buildEndpointPopup(p, opt, ctx.role);
    }
    if (!content) return;

    activePopupRef.current = ctx;
    if (!popupRef.current) {
      const popup = new Popup({
        closeButton: true,
        closeOnClick: true,
        maxWidth: '280px',
        offset: 14,
      });
      popup.on('close', () => {
        activePopupRef.current = null;
      });
      popupRef.current = popup;
    }

    popupRef.current.setLngLat(ctx.lngLat).setDOMContent(content).addTo(m);
  }, []);

  const applyRoute = useCallback(() => {
    const m = mapRef.current;
    const p = planRef.current;
    const opt = optionRef.current;
    if (!m || !readyRef.current) return;
    const src = m.getSource('route') as GeoJSONSource | undefined;
    if (!src) return;
    (m.getSource('alts') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: (p?.alternatives ?? []).map((a) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: a.line },
      })),
    });
    if (!p || !opt) {
      src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    src.setData(
      colorRoute(
        p.route.line,
        p.points.map((pt) => pt.km),
        opt.levels,
      ),
    );
  }, []);

  const applySat = useCallback(() => {
    const m = mapRef.current;
    if (!m || !readyRef.current) return;
    m.setLayoutProperty('satellite', 'visibility', satRef.current ? 'visible' : 'none');
  }, []);

  const updateTownMarkerColors = useCallback(() => {
    const opt = optionRef.current;
    if (!opt) return;
    for (const entry of townMarkersRef.current) {
      const level = normalizeLevel(opt.levels[Math.min(entry.stop.point, opt.levels.length - 1)]);
      const meta = LEVEL_META[level];
      entry.dot.style.backgroundColor = meta.color;
      entry.dot.style.boxShadow = meta.dotRing;
      entry.button.setAttribute('aria-label', `${entry.stop.name} (${formatKm(entry.stop.km)} km): ${meta.label}`);
    }
  }, []);

  // Initialize MapLibre map, layers, and static route event listeners once.
  useEffect(() => {
    if (!box.current) return;
    const m = new MlMap({
      container: box.current,
      style: STYLE,
      center: [78.2, 27.8],
      zoom: 5.4,
      // Keep the map on the subcontinent: the daily satellite pass has gaps elsewhere.
      maxBounds: [
        [60, 4],
        [102, 38],
      ],
      minZoom: 3.5,
      // On a scrolling page, a plain wheel scroll should scroll the page, not zoom the map.
      cooperativeGestures: cooperative,
      locale:
        LANG === 'hi'
          ? {
              'CooperativeGesturesHandler.WindowsHelpText': 'नक्शा ज़ूम करने के लिए Ctrl + स्क्रॉल करें',
              'CooperativeGesturesHandler.MacHelpText': 'नक्शा ज़ूम करने के लिए ⌘ + स्क्रॉल करें',
              'CooperativeGesturesHandler.MobileHelpText': 'नक्शा हिलाने के लिए दो उँगलियों का उपयोग करें',
            }
          : undefined,
      attributionControl: { compact: true },
    });
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right');

    m.on('load', () => {
      m.addSource('satellite', {
        type: 'raster',
        tiles: [satTiles(satDayRef.current)],
        tileSize: 256,
        maxzoom: 9,
        bounds: [60, 4, 102, 38],
        attribution: 'Satellite: NASA GIBS / NOAA-20 VIIRS',
      });
      m.addLayer({
        id: 'satellite',
        type: 'raster',
        source: 'satellite',
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 0.9 },
      });
      m.addSource('alts', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({
        id: 'alts',
        type: 'line',
        source: 'alts',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#64748b', 'line-width': 4, 'line-opacity': 0.75, 'line-dasharray': [1.5, 1.5] },
      });
      m.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({
        id: 'route-casing',
        type: 'line',
        source: 'route',
        paint: { 'line-color': '#0f172a', 'line-width': 10, 'line-opacity': 0.3 },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      });
      m.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        paint: {
          'line-color': ['match', ['get', 'level'], 'H', LEVEL_META.H.color, 'M', LEVEL_META.M.color, LEVEL_META.L.color],
          'line-width': 6,
        },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      });
      // Wide invisible hit layer so tapping route segments works cleanly on mobile.
      m.addLayer({
        id: 'route-hit',
        type: 'line',
        source: 'route',
        paint: { 'line-color': '#000000', 'line-width': 22, 'line-opacity': 0 },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      });

      m.on('mouseenter', 'route-hit', () => {
        m.getCanvas().style.cursor = 'pointer';
      });
      m.on('mouseleave', 'route-hit', () => {
        m.getCanvas().style.cursor = '';
      });
      m.on('click', 'route-hit', (e) => {
        const feature = e.features?.[0];
        const rawSeg = feature?.properties?.segIndex;
        const segIndex = typeof rawSeg === 'number' ? rawSeg : Number(rawSeg);
        if (!Number.isFinite(segIndex)) return;
        renderPopup({ kind: 'segment', segIndex, lngLat: [e.lngLat.lng, e.lngLat.lat] });
      });

      readyRef.current = true;
      applyRoute();
      applySat();
    });

    mapRef.current = m;
    return () => {
      readyRef.current = false;
      closePopup();
      endpointMarkersRef.current.forEach((mk) => mk.remove());
      townMarkersRef.current.forEach((t) => t.marker.remove());
      airportMarkersRef.current.forEach((mk) => mk.remove());
      endpointMarkersRef.current = [];
      townMarkersRef.current = [];
      airportMarkersRef.current = [];
      m.remove();
      mapRef.current = null;
    };
  }, [applyRoute, applySat, closePopup, renderPopup]);

  // Fit bounds and rebuild plan-scoped markers (origin/destination, towns, airports) only when plan changes.
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;

    closePopup();
    endpointMarkersRef.current.forEach((mk) => mk.remove());
    townMarkersRef.current.forEach((t) => t.marker.remove());
    airportMarkersRef.current.forEach((mk) => mk.remove());
    endpointMarkersRef.current = [];
    townMarkersRef.current = [];
    airportMarkersRef.current = [];

    if (!plan) {
      applyRoute();
      return;
    }

    if (plan.route.line.length > 0) {
      const lons = plan.route.line.map((c) => c[0]);
      const lats = plan.route.line.map((c) => c[1]);
      m.fitBounds(
        [
          [Math.min(...lons), Math.min(...lats)],
          [Math.max(...lons), Math.max(...lats)],
        ],
        { padding: { top: 64, bottom: 72, left: 56, right: 56 }, duration: 800 },
      );
    }

    // Origin & destination markers.
    const fromBtn = createEndpointMarkerEl('from', plan.from.name);
    fromBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      renderPopup({ kind: 'endpoint', role: 'from', lngLat: [plan.from.lon, plan.from.lat] });
    });
    const toBtn = createEndpointMarkerEl('to', plan.to.name);
    toBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      renderPopup({ kind: 'endpoint', role: 'to', lngLat: [plan.to.lon, plan.to.lat] });
    });
    endpointMarkersRef.current = [
      new Marker({ element: fromBtn, anchor: 'bottom' }).setLngLat([plan.from.lon, plan.from.lat]).addTo(m),
      new Marker({ element: toBtn, anchor: 'bottom' }).setLngLat([plan.to.lon, plan.to.lat]).addTo(m),
    ];

    // Intermediate town markers (skip origin/destination endpoints to avoid duplicates).
    const fromName = plan.from.name.trim().toLowerCase();
    const toName = plan.to.name.trim().toLowerCase();
    const lastPtIdx = plan.points.length - 1;
    const towns: TownMarkerEntry[] = [];

    plan.alongTheWay.forEach((stop, stopIndex) => {
      const lower = stop.name.trim().toLowerCase();
      if (stop.point <= 0 || stop.point >= lastPtIdx || lower === fromName || lower === toName) return;
      const pt = plan.points[stop.point];
      if (!pt) return;

      const btn = el(
        'button',
        'flex h-7 w-7 items-center justify-center rounded-full bg-transparent transition hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer',
      );
      btn.type = 'button';

      const dot = el('span', 'h-3 w-3 rounded-full border-2 border-white shadow-md');
      btn.appendChild(dot);

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        renderPopup({ kind: 'town', stopIndex, lngLat: [pt.lon, pt.lat] });
      });

      const marker = new Marker({ element: btn, anchor: 'center' }).setLngLat([pt.lon, pt.lat]).addTo(m);
      towns.push({ marker, dot, button: btn, stop, stopIndex });
    });
    townMarkersRef.current = towns;

    // Clickable airport visibility markers (works on desktop and mobile).
    airportMarkersRef.current = plan.airports.map((a, airportIndex) => {
      const foggy = a.fog || (a.visibilityM ?? 99999) < 1000;
      const visText = a.visibilityM != null ? (a.visibilityM >= 10000 ? '10+ km' : `${a.visibilityM} m`) : '?';

      const btn = el(
        'button',
        `flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold shadow-md ring-1 transition hover:scale-105 cursor-pointer ${
          foggy
            ? 'bg-red-600/95 text-white ring-red-200/70'
            : 'bg-slate-900/90 text-cyan-100 ring-cyan-400/40 backdrop-blur-sm'
        }`,
      );
      btn.type = 'button';
      btn.setAttribute('aria-label', `${a.name} airport visibility ${visText}`);
      btn.textContent = `✈ ${visText}`;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        renderPopup({ kind: 'airport', airportIndex, lngLat: [a.lon, a.lat] });
      });

      // Sit just below the airport point so the city's own pin above it stays readable.
      return new Marker({ element: btn, anchor: 'top', offset: [0, 10] }).setLngLat([a.lon, a.lat]).addTo(m);
    });

    applyRoute();
    updateTownMarkerColors();
  }, [applyRoute, closePopup, plan, renderPopup, updateTownMarkerColors]);

  // Synchronize route colors, town marker colors, and any open time-sensitive popup when option changes.
  useEffect(() => {
    applyRoute();
    updateTownMarkerColors();

    const active = activePopupRef.current;
    if (active && (active.kind === 'segment' || active.kind === 'town' || active.kind === 'endpoint')) {
      renderPopup(active);
    }
  }, [applyRoute, option, renderPopup, updateTownMarkerColors]);

  // Show or hide the satellite layer independently of route updates.
  useEffect(() => {
    applySat();
  }, [applySat, sat]);

  // Keep MapLibre canvas sized properly when sidebar collapses or viewport changes.
  useEffect(() => {
    const container = box.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      mapRef.current?.resize();
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  // Fly to a requested airport and open its METAR popup (e.g., from Airport Visibility view).
  useEffect(() => {
    const m = mapRef.current;
    const p = planRef.current;
    if (!m || !p || !focusAirport) return;
    const airportIndex = p.airports.findIndex((a) => a.station === focusAirport.station);
    if (airportIndex < 0) return;
    const airport = p.airports[airportIndex]!;
    m.flyTo({ center: [airport.lon, airport.lat], zoom: Math.max(m.getZoom(), 8.2), duration: 700 });
    renderPopup({ kind: 'airport', airportIndex, lngLat: [airport.lon, airport.lat] });
  }, [focusAirport, renderPopup]);

  // Use the newest satellite day NASA has actually published.
  useEffect(() => {
    let live = true;
    void latestSatelliteDay().then((day) => {
      if (!live) return;
      setSatDay(day);
      satDayRef.current = day; // used if the map style has not loaded yet
      const src = mapRef.current?.getSource('satellite') as RasterTileSource | undefined;
      src?.setTiles([satTiles(day)]);
    });
    return () => {
      live = false;
    };
  }, []);

  // Pins for drivers' road reports.
  useEffect(() => {
    const m = mapRef.current;
    reportMarkersRef.current.forEach((mk) => mk.remove());
    reportMarkersRef.current = [];
    if (!m) return;
    reportMarkersRef.current = reports.map((r) => {
      const meta = KIND_META[r.kind];
      const pin = el(
        'button',
        'flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm shadow-lg ring-2 ring-amber-400 cursor-pointer',
        meta.icon,
      );
      (pin as HTMLButtonElement).type = 'button';
      const mins = Math.max(0, Math.round((Date.now() / 1000 - r.createdAtS) / 60));
      const title = LANG === 'hi' ? meta.hi : meta.en;
      const ago = LANG === 'hi' ? `${mins} मिनट पहले · ड्राइवर रिपोर्ट` : `${mins} min ago · driver report`;
      pin.setAttribute('aria-label', `${title}, ${ago}${r.note ? `: ${r.note}` : ''}`);
      pin.addEventListener('click', (e) => {
        e.stopPropagation();
        const box = el('div', 'p-1 text-slate-800');
        box.appendChild(el('div', 'text-sm font-semibold', `${meta.icon} ${title}`));
        if (r.note) box.appendChild(el('div', 'mt-0.5 text-xs', r.note));
        box.appendChild(el('div', 'mt-1 text-[11px] text-slate-500', ago));
        new Popup({ offset: 16, maxWidth: '240px' }).setLngLat([r.lon, r.lat]).setDOMContent(box).addTo(m);
      });
      return new Marker({ element: pin, anchor: 'center' }).setLngLat([r.lon, r.lat]).addTo(m);
    });
  }, [reports]);

  // Live position dot in drive mode.
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    if (!me) {
      meMarkerRef.current?.remove();
      meMarkerRef.current = null;
      return;
    }
    if (!meMarkerRef.current) {
      const dot = el('div', 'h-4 w-4 rounded-full border-2 border-white bg-blue-500 shadow-[0_0_0_6px_rgba(59,130,246,0.3)]');
      dot.setAttribute('aria-label', 'You are here');
      meMarkerRef.current = new Marker({ element: dot, anchor: 'center' }).setLngLat([me.lon, me.lat]).addTo(m);
    } else {
      meMarkerRef.current.setLngLat([me.lon, me.lat]);
    }
    if (follow) m.easeTo({ center: [me.lon, me.lat], zoom: Math.max(m.getZoom(), 9), duration: 600 });
  }, [me, follow]);

  // A shared alert link opens the map on that spot (when no route is being shown).
  useEffect(() => {
    const m = mapRef.current;
    if (!m || !focus || planRef.current) return;
    m.jumpTo({ center: [focus.lon, focus.lat], zoom: 9 });
  }, [focus]);

  const [y, mo, d] = satDay.split('-').map(Number);
  const dayLabel = new Date(Date.UTC(y!, mo! - 1, d!)).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

  return (
    <div className="relative h-full w-full">
      <div ref={box} className="h-full w-full" aria-label="Route map" />

      <button
        type="button"
        onClick={() => setSat((v) => !v)}
        aria-pressed={sat}
        className={`absolute left-3 top-3 rounded-xl px-3 py-1.5 text-xs font-semibold shadow-lg ring-1 backdrop-blur-md transition cursor-pointer ${
          sat
            ? 'bg-cyan-500/95 text-slate-950 ring-cyan-200/80'
            : 'bg-slate-900/85 text-slate-100 ring-white/15 hover:bg-slate-900'
        }`}
        title="Real fog shows as a smooth white sheet over the plains"
      >
        🛰 {sat ? `${T('Satellite on')} · ${dayLabel}, ~1:30 PM` : T('Show real fog from satellite')}
      </button>

      {/* Compact floating map legend */}
      <div className="pointer-events-auto absolute bottom-3 left-3 z-10 max-w-[200px] sm:max-w-none">
        {legendOpen ? (
          <div className="rounded-xl bg-slate-900/88 p-2.5 text-[11px] text-slate-100 shadow-xl ring-1 ring-white/15 backdrop-blur-md">
            <div className="mb-1.5 flex items-center justify-between gap-4">
              <span className="font-semibold tracking-wide text-cyan-300 uppercase text-[10px]">{T('Fog Legend')}</span>
              <button
                type="button"
                onClick={() => setLegendOpen(false)}
                aria-label="Hide map legend"
                className="rounded px-1 text-slate-400 hover:text-white cursor-pointer"
              >
                ×
              </button>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="h-2 w-4 rounded-full bg-fog-high" />
                <span>{T('High fog risk')}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-4 rounded-full bg-fog-medium" />
                <span>{T('Medium fog risk')}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-4 rounded-full bg-fog-low" />
                <span>{T('Low fog risk')}</span>
              </div>
              <div className="my-1.5 border-t border-white/10" />
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 ring-1 ring-white/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 ring-1 ring-white/80 -ml-1" />
                <span>{T('Origin / Destination')}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-500" />
                <span>{T('Town stops')}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-slate-800 px-1 py-px text-[9px] font-semibold text-cyan-200 ring-1 ring-cyan-400/40">
                  ✈
                </span>
                <span>{T('Airport visibility')}</span>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setLegendOpen(true)}
            className="rounded-xl bg-slate-900/88 px-3 py-1.5 text-[11px] font-semibold text-cyan-200 shadow-lg ring-1 ring-white/15 backdrop-blur-md hover:bg-slate-900 cursor-pointer"
          >
            Legend
          </button>
        )}
      </div>
    </div>
  );
}
