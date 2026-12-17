import { useState } from 'react';
import type { Spot } from '../lib/api';
import { defaultStart, fromIstInput } from '../lib/format';
import PlaceInput from './PlaceInput';

export const PRESETS: { label: string; from: Spot; to: Spot }[] = [
  { label: 'Delhi → Agra', from: { name: 'Delhi', lat: 28.6139, lon: 77.209 }, to: { name: 'Agra', lat: 27.1767, lon: 78.0081 } },
  { label: 'Lucknow → Agra', from: { name: 'Lucknow', lat: 26.8467, lon: 80.9462 }, to: { name: 'Agra', lat: 27.1767, lon: 78.0081 } },
  { label: 'Delhi → Chandigarh', from: { name: 'Delhi', lat: 28.6139, lon: 77.209 }, to: { name: 'Chandigarh', lat: 30.7333, lon: 76.7794 } },
  { label: 'Amritsar → Ludhiana', from: { name: 'Amritsar', lat: 31.634, lon: 74.8723 }, to: { name: 'Ludhiana', lat: 30.901, lon: 75.8573 } },
];

interface Props {
  busy: boolean;
  onSubmit: (from: Spot, to: Spot, start: Date) => void;
}

export default function TripForm({ busy, onSubmit }: Props) {
  const [from, setFrom] = useState<Spot | null>(PRESETS[0]!.from);
  const [to, setTo] = useState<Spot | null>(PRESETS[0]!.to);
  const [start, setStart] = useState(defaultStart());
  const ready = !!from && !!to && !!start && !busy;

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (from && to) onSubmit(from, to, fromIstInput(start));
      }}
    >
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="rounded-full border border-slate-300 bg-white px-3 py-1 text-sm hover:border-slate-900"
            onClick={() => {
              setFrom(p.from);
              setTo(p.to);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <PlaceInput label="From" value={from} onChange={setFrom} placeholder="e.g. Delhi" />
        <PlaceInput label="To" value={to} onChange={setTo} placeholder="e.g. Agra" />
      </div>
      <label className="block">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Planned start (India time)</span>
        <input
          type="datetime-local"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          required
        />
      </label>
      <button
        type="submit"
        disabled={!ready}
        className="w-full rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? 'Checking fog along the route…' : 'When should we leave?'}
      </button>
    </form>
  );
}
