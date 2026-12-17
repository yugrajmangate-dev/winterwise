import { useEffect, useRef, useState } from 'react';
import { searchPlaces, type Place, type Spot } from '../lib/api';

interface Props {
  label: string;
  value: Spot | null;
  onChange: (s: Spot | null) => void;
  placeholder?: string;
}

/** Text box with suggestions from the place search. */
export default function PlaceInput({ label, value, onChange, placeholder }: Props) {
  const [text, setText] = useState(value?.name ?? '');
  const [options, setOptions] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const typed = useRef(false);

  useEffect(() => {
    if (!typed.current) setText(value?.name ?? '');
  }, [value]);

  useEffect(() => {
    if (!typed.current || text.trim().length < 2) {
      setOptions([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchPlaces(text, ctrl.signal)
        .then((p) => {
          setOptions(p);
          setOpen(true);
        })
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [text]);

  const pick = (p: Place) => {
    typed.current = false;
    setText(p.name);
    setOpen(false);
    onChange({ name: p.name, lat: p.lat, lon: p.lon });
  };

  return (
    <label className="relative block">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
      <input
        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          typed.current = true;
          setText(e.target.value);
          onChange(null);
        }}
        onFocus={() => options.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        autoComplete="off"
      />
      {open && options.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          {options.map((p) => (
            <li key={`${p.lat},${p.lon}`}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left hover:bg-slate-100"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
              >
                {p.name} <span className="text-sm text-slate-500">{p.region}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}
