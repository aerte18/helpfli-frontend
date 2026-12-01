import { useEffect, useId, useState } from 'react';
import LocationPicker from './LocationPicker';

export default function DiscoveryForm({ config, initial = {}, busy = false, onSubmit, onChange }) {
  const id = useId();
  const [description, setDescription] = useState(initial.description || '');
  const [category, setCategory] = useState(initial.category === 'agd' && config.categories.some(c => c.id === 'agd-rtv') ? 'agd-rtv' : initial.category || '');
  const [city, setCity] = useState(initial.city || (config.locationsEnabled ? '' : config.cities[0]?.id || 'warszawa'));
  const [service, setService] = useState(initial.service || '');
  const [location, setLocation] = useState(initial.location || null);
  const [radiusKm, setRadiusKm] = useState(initial.radiusKm || 20);
  const services = config.categories.find(c => c.id === category)?.services || [];
  const criteria = { description, category, city, service, ...(config.locationsEnabled ? { location, radiusKm } : {}) };
  useEffect(() => { onChange?.(criteria); }, [description, category, city, service, location, radiusKm, onChange]);
  return (
    <form className="space-y-3" onSubmit={event => {
      event.preventDefault();
      onSubmit({ ...criteria, description: description.trim() });
    }}>
      <label className="block text-sm font-semibold" htmlFor={`${id}-description`}>W czym potrzebujesz pomocy?</label>
      <textarea id={`${id}-description`} value={description} onChange={e => setDescription(e.target.value)}
        maxLength={2000} rows={3} data-clarity-mask="true" className="w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900"
        placeholder="Np. cieknie kran albo pralka nie odprowadza wody" aria-describedby={`${id}-help`} />
      <p id={`${id}-help`} className="text-xs text-slate-600">Opisz potrzebę bez danych kontaktowych i dokładnego adresu. {config.expanded ? 'Wybierz kategorię, konkretną usługę i miejscowość albo skorzystaj z rozmowy z asystentem.' : 'Pilotaż: Warszawa, hydraulika, elektryka i naprawa AGD.'}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm" htmlFor={`${id}-category`}><span>Kategoria</span>
          <select id={`${id}-category`} value={category} onChange={e => { setCategory(e.target.value); setService(''); }} className="block w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900">
            <option value="">Rozpoznaj z opisu</option>
            {config.categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        {services.length > 0 && <label className="space-y-1 text-sm"><span>Usługa / podkategoria</span>
          <select aria-label="Usługa / podkategoria" value={service} onChange={e => setService(e.target.value)} className="block w-full rounded-lg border p-3">
            <option value="">Rozpoznaj usługę z opisu</option><option value="*">Wszystkie usługi w kategorii</option>{services.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select></label>}
        <LocationPicker config={config} city={city} location={location} onChange={(nextCity, nextLocation) => { setCity(nextCity); setLocation(nextLocation); }} disabled={busy} legacyLabel="Miasto" />
        {config.locationsEnabled && <label className="space-y-1 text-sm"><span>Promień wyszukiwania</span><select aria-label="Promień wyszukiwania" value={radiusKm} onChange={e => setRadiusKm(Number(e.target.value))} className="block w-full rounded-lg border p-3">
          {(config.radiusOptions || [5, 10, 20, 50, 100]).map(r => <option key={r} value={r}>{r} km</option>)}
        </select></label>}
      </div>
      <button type="submit" disabled={busy || (!description.trim() && !category) || (config.locationsEnabled && !location?.token)} className="btn-helpfli-primary min-h-[48px] rounded-xl px-5 py-3 disabled:opacity-50">
        {busy ? 'Szukam wykonawców…' : 'Znajdź wykonawców'}
      </button>
      <p className="text-xs text-slate-600">Wyszukiwanie bez zakładania konta. Cenę i termin potwierdzisz z wykonawcą.</p>
    </form>
  );
}
