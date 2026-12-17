import { useEffect, useRef } from 'react';
import { Map as MlMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

// The bundled build cannot find MapLibre's worker next to itself; point it at the copied file.
setWorkerUrl(workerUrl);
import type { PlanResponse } from '../lib/api';
import { colorRoute } from '../lib/routeGeo';

const STYLE = 'https://tiles.openfreemap.org/styles/positron';
const COLORS = { L: '#16a34a', M: '#f59e0b', H: '#dc2626' };

interface Props {
  plan: PlanResponse | null;
  levels: string | null;
}

export default function MapView({ plan, levels }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const ready = useRef(false);
  /** Work to run once the map style has loaded. */
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const m = new MlMap({
      container: box.current,
      style: STYLE,
      center: [78.2, 27.8],
      zoom: 5.4,
      attributionControl: { compact: true },
    });
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    m.on('load', () => {
      m.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({
        id: 'route-casing',
        type: 'line',
        source: 'route',
        paint: { 'line-color': '#0f172a', 'line-width': 9, 'line-opacity': 0.25 },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      });
      m.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        paint: {
          'line-color': ['match', ['get', 'level'], 'H', COLORS.H, 'M', COLORS.M, COLORS.L],
          'line-width': 6,
        },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      });
      ready.current = true;
      pending.current?.();
      pending.current = null;
    });
    map.current = m;
    return () => {
      ready.current = false;
      m.remove();
    };
  }, []);

  // Redraw the route colours when the plan or the chosen start time changes.
  useEffect(() => {
    const m = map.current;
    if (!m || !plan || !levels) return;
    const draw = () => {
      const src = m.getSource('route') as GeoJSONSource | undefined;
      src?.setData(colorRoute(plan.route.line, plan.points.map((p) => p.km), levels));
    };
    if (ready.current) draw();
    else pending.current = draw;
  }, [plan, levels]);

  // Fit the view and place airport markers when a new plan arrives.
  useEffect(() => {
    const m = map.current;
    if (!m || !plan) return;
    const lons = plan.route.line.map((c) => c[0]);
    const lats = plan.route.line.map((c) => c[1]);
    m.fitBounds(
      [
        [Math.min(...lons), Math.min(...lats)],
        [Math.max(...lons), Math.max(...lats)],
      ],
      { padding: 60, duration: 800 },
    );
    markers.current.forEach((mk) => mk.remove());
    markers.current = plan.airports.map((a) => {
      const el = document.createElement('div');
      const foggy = a.fog || (a.visibilityM ?? 99999) < 1000;
      el.className = `rounded-md px-1.5 py-0.5 text-[11px] font-semibold shadow ${foggy ? 'bg-red-600 text-white' : 'bg-white text-slate-800'}`;
      el.textContent = `✈ ${a.visibilityM != null ? (a.visibilityM >= 10000 ? '10+ km' : `${a.visibilityM} m`) : '?'}`;
      el.title = `${a.name}: ${a.raw}`;
      return new Marker({ element: el }).setLngLat([a.lon, a.lat]).addTo(m);
    });
  }, [plan]);

  return <div ref={box} className="h-full w-full" aria-label="Route map" />;
}
