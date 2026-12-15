import { useState } from 'react';
import type { Stop } from './types';
import { CODES_RE, DEFAULT_STOPS, cleanCodes, uid } from './storage';

interface Props {
  stops: Stop[];
  onSave: (s: Stop[]) => void;
  onClose: () => void;
}

export default function Settings({ stops, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<Stop[]>(stops.map((s) => ({ ...s })));
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [walk, setWalk] = useState('5');
  const [err, setErr] = useState('');

  const patch = (id: string, p: Partial<Stop>) =>
    setDraft((d) => d.map((s) => (s.id === id ? { ...s, ...p } : s)));

  const add = () => {
    const c = cleanCodes(code);
    if (!CODES_RE.test(c)) { setErr('Each stop code must be exactly 8 digits (separate several with commas).'); return; }
    if (draft.some((s) => s.code === c)) { setErr('That stop code is already in the list.'); return; }
    setDraft((d) => [...d, { id: uid(), name: name.trim() || `STOP ${c.split(',')[0]}`, code: c, walk: Math.max(0, Number(walk) || 0) }]);
    setName(''); setCode(''); setWalk('5'); setErr('');
  };

  const save = () => {
    if (draft.length === 0) { setErr('Keep at least one stop.'); return; }
    const cleaned = draft.map((s) => ({ ...s, code: cleanCodes(s.code) }));
    if (cleaned.some((s) => !CODES_RE.test(s.code))) { setErr('Every stop code must be 8 digits (separate several with commas).'); return; }
    onSave(cleaned);
  };

  return (
    <div className="overlay" role="presentation">
      <div className="win dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <div className="titlebar">
          <span id="dlg-title">Edit Stops</span>
          <button className="tb-btn" onClick={onClose} aria-label="Close dialog">X</button>
        </div>
        <div className="dialog-body">
          <p className="hint">Walking time is how many minutes it takes you to reach the stop. It drives the green / yellow / red countdown.</p>
          <ul className="stop-list">
            {draft.map((s) => (
              <li key={s.id} className="stop-item inset">
                <label className="f-name">Name
                  <input value={s.name} onChange={(e) => patch(s.id, { name: e.target.value })} />
                </label>
                <label className="f-code">Code(s)
                  <input inputMode="numeric" value={s.code}
                    onChange={(e) => patch(s.id, { code: e.target.value.replace(/[^\d,\s]/g, '') })} />
                </label>
                <label className="f-walk">Walk (min)
                  <input type="number" min={0} max={60} value={s.walk}
                    onChange={(e) => patch(s.id, { walk: Math.max(0, Number(e.target.value) || 0) })} />
                </label>
                <button className="btn" onClick={() => setDraft((d) => d.filter((x) => x.id !== s.id))}>Remove</button>
              </li>
            ))}
          </ul>

          <fieldset className="add inset">
            <legend>Add stop</legend>
            <label className="f-name">Name
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Home" />
            </label>
            <label className="f-code">Code(s), 8 digits each
              <input inputMode="numeric" value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d,\s]/g, ''))} placeholder="31008134,31008137" />
            </label>
            <label className="f-walk">Walk (min)
              <input type="number" min={0} max={60} value={walk} onChange={(e) => setWalk(e.target.value)} />
            </label>
            <button className="btn" onClick={add}>Add</button>
          </fieldset>

          <p className="hint">Each platform and direction has its own code, so list both directions separated by commas to see all departures. To test codes, open <code>/ovapi/tpc/&lt;code&gt;,&lt;code&gt;</code> on this site: valid codes return JSON with a Stop name and Passes.</p>
          {err && <p className="err" role="alert">{err}</p>}
        </div>
        <div className="dialog-foot">
          <button className="btn" onClick={() => setDraft(DEFAULT_STOPS.map((s) => ({ ...s })))}>Reset defaults</button>
          <span className="spacer" />
          <button className="btn" onClick={save}>Save</button>
          <button className="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
