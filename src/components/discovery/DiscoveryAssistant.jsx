import { useEffect, useRef, useState } from 'react';
import { postDiscovery } from '../../lib/discoveryApi';
import LocationPicker from './LocationPicker';

export default function DiscoveryAssistant({ config, initial = {}, onSearch, onDraft, busy, onChange }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState(initial.description || '');
  const [intent, setIntent] = useState(null);
  const [draftDescription, setDraftDescription] = useState(initial.description || '');
  const [category, setCategory] = useState(initial.category === 'agd' && config.categories.some(c => c.id === 'agd-rtv') ? 'agd-rtv' : initial.category || '');
  const [city, setCity] = useState(initial.city || '');
  const [service, setService] = useState(initial.service || '');
  const [location, setLocation] = useState(initial.location || null);
  const [radiusKm, setRadiusKm] = useState(initial.radiusKm || 20);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function submit(event) {
    event.preventDefault(); if (!text.trim() || loading) return;
    const updated = [...messages, { role: 'user', content: text.trim() }].slice(-9);
    setDraftDescription(previous => previous.trim() === text.trim() ? previous : (previous ? `${previous}\n${text.trim()}` : text.trim()).slice(0, 2000));
    const request = new AbortController(); controller.current?.abort(); controller.current = request;
    const timer = setTimeout(() => request.abort(), 9000);
    setMessages(updated); setText(''); setLoading(true); setError(''); setIntent(null);
    try {
      const result = await postDiscovery('intent', { messages: updated, category, city, service, ...(location ? { location } : {}) }, request.signal);
      if (request.signal.aborted) return;
      setIntent(result); setCategory(result.criteria.category || ''); setCity(result.locationQuery || result.criteria.city || '');
      setService(result.criteria.service || '');
      if (!result.criteria.location) setLocation(null);
      setMessages([...updated, { role: 'assistant', content: result.reply }].slice(-8));
    } catch (e) {
      if (controller.current === request) setError(e.name === 'AbortError' ? 'Rozmowa trwała zbyt długo. Spróbuj ponownie lub wybierz usługę ręcznie.' : e.message);
    } finally { clearTimeout(timer); if (controller.current === request) setLoading(false); }
  }
  const criteria = { description: draftDescription, category, city, service, urgency: intent?.criteria.urgency || 'standard', ...(config.locationsEnabled ? { location, radiusKm } : {}) };
  useEffect(() => { onChange?.(criteria); }, [category, city, service, location, radiusKm, draftDescription, criteria.urgency, onChange]);
  const ready = Boolean(category && city && criteria.description && (!config.locationsEnabled || location?.token));
  const services = config.categories.find(c => c.id === category)?.services || [];
  return <section className="space-y-4 rounded-2xl border border-indigo-200 bg-white p-4" aria-label="Asystent wyszukiwania">
    <p className="text-sm text-slate-600">Opisz potrzebę. Asystent pomoże wybrać usługę i miasto. Nie wysyła sam zleceń, wiadomości ani płatności.</p>
    <div role="log" aria-label="Rozmowa o wyszukiwaniu" aria-live="polite" className="max-h-80 space-y-3 overflow-y-auto" data-clarity-mask="true">
      {messages.map((m, i) => <p key={i} className={`rounded-xl p-3 text-sm whitespace-pre-wrap ${m.role === 'user' ? 'bg-slate-100' : 'bg-indigo-50'}`}><span className="font-semibold">{m.role === 'user' ? 'Ty' : 'Asystent'}: </span>{m.content}</p>)}
    </div>
    {intent?.safety && <p role="alert" className="rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm">{intent.safety}</p>}
    {intent && <p className="text-xs text-slate-500">{intent.mode === 'model' ? 'Interpretacja z pomocą modelu AI; wybory możesz poprawić.' : 'Tryb regułowy — model AI nie był użyty lub jest niedostępny. Wybory możesz uzupełnić ręcznie.'}</p>}
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm font-medium" htmlFor="discovery-chat-message">Wiadomość do asystenta</label>
      <textarea id="discovery-chat-message" value={text} onChange={e => setText(e.target.value)} maxLength={1000} rows={2}
        className="w-full rounded-xl border border-slate-300 p-3" data-clarity-mask="true" placeholder="Np. pralka nie odprowadza wody, mieszkam w Krakowie" />
      <button disabled={loading || !text.trim()} className="btn-helpfli-primary min-h-[44px] rounded-lg px-4 py-2 disabled:opacity-50">{loading ? 'Analizuję potrzebę…' : 'Wyślij wiadomość'}</button>
    </form>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">Usługa do wyszukania<select aria-label="Usługa do wyszukania" value={category} onChange={e => { setCategory(e.target.value); setService(''); }} className="mt-1 block w-full rounded-lg border p-3"><option value="">Wybierz usługę</option>{config.categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      {services.length > 0 && <label className="text-sm">Usługa / podkategoria<select aria-label="Usługa / podkategoria" value={service} onChange={e => setService(e.target.value)} className="mt-1 block w-full rounded-lg border p-3"><option value="">Doprecyzuj usługę w rozmowie</option><option value="*">Wszystkie usługi w kategorii</option>{services.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>}
      <LocationPicker config={config} city={city} location={location} onChange={(nextCity, nextLocation) => { setCity(nextCity); setLocation(nextLocation); }} disabled={loading || busy} />
      {config.locationsEnabled && <label className="text-sm">Promień wyszukiwania<select aria-label="Promień wyszukiwania" value={radiusKm} onChange={e => setRadiusKm(Number(e.target.value))} className="mt-1 block w-full rounded-lg border p-3">{(config.radiusOptions || [5, 10, 20, 50, 100]).map(r => <option key={r} value={r}>{r} km</option>)}</select></label>}
    </div>
    <div className="flex flex-wrap gap-3">
      <button type="button" disabled={!ready || busy || loading} onClick={() => onSearch(criteria)} className="btn-helpfli-primary min-h-[44px] rounded-lg px-4 py-2 disabled:opacity-50">Znajdź wykonawców z rozmowy</button>
      <button type="button" disabled={!ready || loading} onClick={() => onDraft(criteria)} className="min-h-[44px] rounded-lg border border-indigo-300 px-4 py-2 text-indigo-800 disabled:opacity-50">Przygotuj zlecenie z rozmowy</button>
    </div>
    <p className="text-xs text-slate-600">Nie wpisuj telefonu, e-maila ani dokładnego adresu. Wysłanie zlecenia wymaga osobnego sprawdzenia i zatwierdzenia formularza.</p>
  </section>;
}
