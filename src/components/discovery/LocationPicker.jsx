import { useEffect, useRef, useState } from 'react';
import { postDiscovery } from '../../lib/discoveryApi';

export default function LocationPicker({ config, city, location, onChange, disabled = false, legacyLabel = 'Miasto wyszukiwania' }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef(null);
  const debounce = useRef(null);
  const gpsAttempt = useRef(0);
  const active = useRef(true);
  const display = config.cities.find(c => c.id === city)?.label || city || '';
  async function lookup(point) {
    clearTimeout(debounce.current);
    if (!point) gpsAttempt.current++;
    controller.current?.abort();
    const request = new AbortController(); controller.current = request;
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; request.abort(); }, 7000);
    setLoading(true); setError(''); setItems([]);
    try {
      const result = await postDiscovery('locations', point ? { point } : { query: display }, request.signal);
      if (!request.signal.aborted) setItems(result.items || []);
      if (!request.signal.aborted && !result.items?.length) setError('Nie znaleziono miejscowości. Sprawdź nazwę lub wpisz sąsiednią miejscowość.');
    } catch (e) {
      if (controller.current === request && !request.signal.aborted) setError(e.message);
      if (active.current && controller.current === request && timedOut) setError('Wyszukiwanie miejscowości trwało zbyt długo. Spróbuj ponownie.');
    } finally { clearTimeout(timeout); if (controller.current === request) setLoading(false); }
  }
  useEffect(() => {
    if (!config.locationsEnabled || location?.token || display.trim().length < 2) { setItems([]); return; }
    const timer = setTimeout(() => lookup(), 600); debounce.current = timer;
    return () => { clearTimeout(timer); controller.current?.abort(); };
  }, [display, location?.token, config.locationsEnabled]);
  useEffect(() => { active.current = true; return () => { active.current = false; controller.current?.abort(); }; }, []);
  if (!config.locationsEnabled) return <label className="space-y-1 text-sm"><span>Miasto</span>
    <select aria-label={legacyLabel} value={city} disabled={disabled} onChange={e => onChange(e.target.value, null)} className="block w-full rounded-lg border p-3">
      <option value="">Wybierz miasto</option>{config.cities.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
    </select></label>;
  function locate() {
    if (!navigator.geolocation) { setError('Przeglądarka nie obsługuje lokalizacji. Wpisz miejscowość.'); return; }
    clearTimeout(debounce.current); controller.current?.abort();
    const attempt = ++gpsAttempt.current;
    setError(''); setLoading(true);
    navigator.geolocation.getCurrentPosition(position => { if (active.current && attempt === gpsAttempt.current) lookup({ lat: position.coords.latitude, lng: position.coords.longitude }); },
      () => { if (active.current && attempt === gpsAttempt.current) { setLoading(false); setError('Nie udostępniono lokalizacji. Możesz wpisać miejscowość ręcznie.'); } },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
  }
  return <div className="space-y-2 sm:col-span-2" data-clarity-mask="true">
    <label className="block text-sm font-medium">Miejscowość
      <input aria-label="Miejscowość wyszukiwania" autoComplete="off" maxLength={100} value={display} disabled={disabled}
        onChange={e => { gpsAttempt.current++; setLoading(false); setError(''); setItems([]); onChange(e.target.value, null); }}
        onKeyDown={e => { if (e.key === 'Enter' && !location?.token) { e.preventDefault(); lookup(); } }}
        placeholder="Wpisz miasto lub wieś, np. Nowy Targ" className="mt-1 block w-full rounded-lg border border-slate-300 p-3 text-base" />
    </label>
    <div className="flex flex-wrap gap-3">
      <button type="button" disabled={disabled || loading || display.trim().length < 2} onClick={() => lookup()} className="min-h-[44px] rounded-lg border px-3 py-2">Znajdź miejscowość</button>
      <button type="button" disabled={disabled || loading} onClick={locate} className="min-h-[44px] rounded-lg border px-3 py-2">Użyj mojej lokalizacji</button>
    </div>
    {loading && <p role="status" className="text-sm">Szukam miejscowości…</p>}
    {items.length > 0 && <ul aria-label="Pasujące miejscowości" className="max-h-64 overflow-y-auto rounded-lg border divide-y">
      {items.map(item => <li key={item.id}><button type="button" className="min-h-[48px] w-full px-3 py-2 text-left hover:bg-indigo-50 focus-visible:outline focus-visible:outline-indigo-600"
        onClick={() => { gpsAttempt.current++; controller.current?.abort(); setItems([]); setError(''); onChange(item.label, item); }}>
        <span className="block font-medium">{item.label}</span><span className="block text-xs text-slate-600">{item.admin}</span>
      </button></li>)}
    </ul>}
    {location?.token ? <p role="status" className="text-sm text-green-800">Wybrano: {location.label} · {location.admin}{location.originMode === 'gps' ? ' · promień od przybliżonej pozycji GPS' : ' · promień od centrum miejscowości'}</p>
      : <p className="text-xs text-slate-600">Wybierz konkretną miejscowość z wyników, aby odróżnić miejsca o tej samej nazwie.</p>}
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    <p className="text-xs text-slate-500">Źródło miejscowości: <a href="https://geo.stat.gov.pl/" target="_blank" rel="noopener noreferrer" className="underline">GUS — Portal Geostatystyczny</a>. Po użyciu GPS do GUS wysyłany jest tylko przybliżony obszar w celu znalezienia pobliskich miejscowości.</p>
  </div>;
}
