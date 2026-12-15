import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { searchPlaces, type Place } from './oulu';

interface Props {
  label: string;
  value: Place | null;
  onChange: (p: Place | null) => void;
  placeholder?: string;
  gps?: boolean;
}

const KIND: Record<string, string> = {
  stop: 'STOP', station: 'STN', venue: 'PLACE', address: 'ADDR', street: 'STREET', gps: 'GPS',
};

export default function PlaceInput({ label, value, onChange, placeholder, gps }: Props) {
  const id = useId();
  const [text, setText] = useState(value?.name ?? '');
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Place[]>([]);
  const [active, setActive] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const typed = useRef(false);

  // Keep the text in sync when the place is set from outside (swap, saved trip).
  useEffect(() => {
    if (value) { typed.current = false; setText(value.name); }
    else if (!typed.current) setText('');
  }, [value]);

  useEffect(() => {
    if (!typed.current) return;
    const q = text.trim();
    if (q.length < 2) { setItems([]); setErr(''); return; }
    const c = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const list = await searchPlaces(q, c.signal);
        setItems(list); setActive(list.length ? 0 : -1); setErr(list.length ? '' : 'NO MATCHES IN OULU'); setOpen(true);
      } catch (e) {
        if (!c.signal.aborted) { setItems([]); setErr(e instanceof Error ? e.message : 'SEARCH FAILED'); setOpen(true); }
      } finally {
        if (!c.signal.aborted) setBusy(false);
      }
    }, 250);
    return () => { clearTimeout(t); c.abort(); };
  }, [text]);

  const pick = (p: Place) => {
    onChange(p); setOpen(false); setItems([]); setErr('');
  };

  const locate = () => {
    if (!navigator.geolocation) { setErr('LOCATION NOT SUPPORTED'); setOpen(true); return; }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        pick({ id: 'gps', name: 'My location', label: 'Current position', layer: 'gps', code: null,
          lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      () => { setBusy(false); setErr('LOCATION UNAVAILABLE'); setOpen(true); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % items.length); }
    else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); setActive((a) => (a <= 0 ? items.length - 1 : a - 1)); }
    else if (e.key === 'Enter' && open && items[active]) { e.preventDefault(); pick(items[active]); }
    else if (e.key === 'Escape') { setOpen(false); }
  };

  const listId = `${id}-list`;
  const showList = open && (items.length > 0 || !!err);

  return (
    <div className="place">
      <label htmlFor={`${id}-in`}>{label}{busy && <span className="place-busy"> searching...</span>}</label>
      <div className="place-row">
        <input id={`${id}-in`} role="combobox" aria-expanded={showList} aria-controls={listId}
          aria-autocomplete="list" autoComplete="off" spellCheck={false}
          aria-activedescendant={showList && active >= 0 ? `${id}-o${active}` : undefined}
          value={text} placeholder={placeholder}
          onChange={(e) => { typed.current = true; setText(e.target.value); if (value) onChange(null); }}
          onFocus={() => { if (items.length) setOpen(true); }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKey} />
        {gps && <button type="button" className="btn gps" onClick={locate} aria-label={`Use my location as ${label}`}>GPS</button>}
      </div>
      {value && value.code && <span className="place-meta">OSL stop {value.code}</span>}
      {showList && (
        <ul id={listId} role="listbox" className="place-list" aria-label={`${label} suggestions`}>
          {err && <li className="place-err" role="presentation">{err}</li>}
          {items.map((p, i) => (
            <li key={p.id + i} id={`${id}-o${i}`} role="option" aria-selected={i === active}
              className={`place-opt${i === active ? ' on' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); pick(p); }} onMouseEnter={() => setActive(i)}>
              <span className={`kind kind-${p.layer}`}>{KIND[p.layer] ?? 'PLACE'}</span>
              <span className="opt-text">
                <span className="opt-name">{p.name}{p.code ? ` (${p.code})` : ''}</span>
                <span className="opt-label">{p.label}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
