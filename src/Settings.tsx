import { useState } from 'react';
import type { Stop } from './types';
import { DEFAULT_STOPS, uid } from './storage';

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
    if (!/^\d{8}$/.test(code)) { setErr('Stop code must be exactly 8 digits.'); return; }
    if (draft.some((s) => s.code === code)) { setErr('That stop code is already in the list.'); return; }
    setDraft((d) => [...d, { id: uid(), name: name.trim() || `STOP ${code}`, code, walk: Math.max(0, Number(walk) || 0) }]);
    setName(''); setCode(''); setWalk('5'); setErr('');
  };

  const save = () => {
    if (draft.length === 0) { setErr('Keep at least one stop.'); return; }
    if (draft.some((s) => !/^\d{8}$/.test(s.code))) { setErr('Every stop code must be 8 digits.'); return; }
    onSave(draft);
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
                <label className="f-code">Code
                  <input inputMode="numeric" maxLength={8} value={s.code}
                    onChange={(e) => patch(s.id, { code: e.target.value.replace(/\D/g, '') })} />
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
            <label className="f-code">Code (8 digits)
              <input inputMode="numeric" maxLength={8} value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="32001234" />
            </label>
            <label className="f-walk">Walk (min)
              <input type="number" min={0} max={60} value={walk} onChange={(e) => setWalk(e.target.value)} />
            </label>
            <button className="btn" onClick={add}>Add</button>
          </fieldset>

          <p className="hint">Not sure of a code? Open <code>/ovapi/tpc/&lt;code&gt;</code> on this site to test it. A valid code returns JSON with a Stop name.</p>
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
