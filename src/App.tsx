import { useEffect, useState } from 'react';
import Rotterdam from './Rotterdam';
import Oulu from './Oulu';
import { loadCrt, saveCrt } from './storage';

type City = 'RTM' | 'OUL';
const CITY_KEY = 'ret95.city.v1';

function initialCity(): City {
  if (location.pathname.startsWith('/oulu')) return 'OUL';
  if (location.pathname.startsWith('/rotterdam')) return 'RTM';
  try { return localStorage.getItem(CITY_KEY) === 'OUL' ? 'OUL' : 'RTM'; } catch { return 'RTM'; }
}

export default function App() {
  const [city, setCity] = useState<City>(initialCity);
  const [crt, setCrt] = useState(loadCrt);

  useEffect(() => {
    try { localStorage.setItem(CITY_KEY, city); } catch { /* storage unavailable */ }
    const path = city === 'OUL' ? '/oulu' : '/';
    if (location.pathname !== path) history.replaceState(null, '', path);
    document.title = city === 'OUL' ? 'OSL Planner 95 - Oulu buses' : 'RET Monitor 95';
  }, [city]);

  const toggleCrt = () => { setCrt((v) => { saveCrt(!v); return !v; }); };

  const switcher = (
    <div className="city" role="group" aria-label="City">
      <button className={`btn${city === 'RTM' ? ' pressed' : ''}`} aria-pressed={city === 'RTM'}
        onClick={() => setCity('RTM')}>RTM</button>
      <button className={`btn${city === 'OUL' ? ' pressed' : ''}`} aria-pressed={city === 'OUL'}
        onClick={() => setCity('OUL')}>OULU</button>
    </div>
  );

  return city === 'OUL'
    ? <Oulu switcher={switcher} crt={crt} onToggleCrt={toggleCrt} />
    : <Rotterdam switcher={switcher} crt={crt} onToggleCrt={toggleCrt} />;
}
