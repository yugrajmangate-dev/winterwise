import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { searchPlaces, type Place, type Spot } from '../lib/api';

interface Props {
  label: string;
  value: Spot | null;
  onChange: (s: Spot | null) => void;
  placeholder?: string;
  dotClass?: string;
}

/** Text box with keyboard-navigable suggestions from the place search API. */
export default function PlaceInput({ label, value, onChange, placeholder, dotClass = 'bg-cyan-400' }: Props) {
  const [text, setText] = useState(value?.name ?? '');
  const [options, setOptions] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const typed = useRef(false);

  useEffect(() => {
    if (!typed.current) setText(value?.name ?? '');
  }, [value]);

  useEffect(() => {
    if (!typed.current || text.trim().length < 2) {
      setOptions([]);
      setHighlight(-1);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchPlaces(text, ctrl.signal)
        .then((p) => {
          setOptions(p);
          setHighlight(p.length > 0 ? 0 : -1);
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
    setHighlight(-1);
    onChange({ name: p.name, lat: p.lat, lon: p.lon });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || options.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => (h + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => (h <= 0 ? options.length - 1 : h - 1));
    } else if (e.key === 'Enter' && highlight >= 0 && options[highlight]) {
      e.preventDefault();
      pick(options[highlight]!);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setHighlight(-1);
    }
  };

  const showHint = text.trim().length > 0 && !value && !open;

  return (
    <label className="relative block">
      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        <span className={`h-2 w-2 rounded-full ${dotClass}`} />
        {label}
      </span>
      <input
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-autocomplete="list"
        className="mt-1.5 w-full rounded-xl border border-slate-400/20 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          typed.current = true;
          setText(e.target.value);
          onChange(null);
        }}
        onKeyDown={onKeyDown}
        onFocus={() => options.length > 0 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        autoComplete="off"
      />
      {showHint && (
        <span className="mt-1 block text-[11px] text-amber-300/90">Select a place from the list</span>
      )}
      {open && options.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-30 mt-1.5 w-full overflow-hidden rounded-xl border border-slate-400/20 bg-[#0b162b] shadow-2xl shadow-black/60 backdrop-blur-xl"
        >
          {options.map((p, i) => (
            <li key={`${p.lat},${p.lon}`} role="option" aria-selected={i === highlight}>
              <button
                type="button"
                className={`w-full px-3.5 py-2.5 text-left text-sm transition cursor-pointer ${
                  i === highlight ? 'bg-cyan-500/18 text-white' : 'text-slate-200 hover:bg-slate-800/80'
                }`}
                onMouseEnter={() => setHighlight(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
              >
                <span className="font-medium">{p.name}</span>{' '}
                {p.region && <span className="text-xs text-slate-400">{p.region}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}
