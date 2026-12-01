import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { postDiscovery } from '../lib/discoveryApi';
import { useDiscoveryConfig } from '../hooks/useDiscoveryConfig';
import { useTelemetry } from '../hooks/useTelemetry';
import DiscoveryForm from '../components/discovery/DiscoveryForm';
import DiscoverySignup from '../components/discovery/DiscoverySignup';
import ExternalPlaces from '../components/discovery/ExternalPlaces';
import MapViewEnhanced from '../components/MapViewEnhanced';
import DiscoveryAssistant from '../components/discovery/DiscoveryAssistant';
import BusinessResults from '../components/discovery/BusinessResults';

export default function Discovery() {
  const { config, loading } = useDiscoveryConfig();
  const location = useLocation();
  const nav = useNavigate();
  const { track } = useTelemetry();
  const params = new URLSearchParams(location.search);
  const fromMail = ['hydraulika', 'elektryka', 'agd'].includes(params.get('category'))
    ? { category: params.get('category'), city: 'warszawa', description: '' } : null;
  const initial = useRef(location.state?.discovery || fromMail || null).current;
  const [composer, setComposer] = useState(initial || {});
  const onComposerChange = useCallback(next => setComposer(previous =>
    previous.description === next.description && previous.category === next.category && previous.city === next.city && previous.urgency === next.urgency
      && previous.service === next.service && previous.location?.token === next.location?.token && previous.radiusKm === next.radiusKm ? previous : next), []);
  const [inputMode, setInputMode] = useState(location.state?.discoveryAssistant ? 'assistant' : 'manual');
  const controller = useRef(null);
  const measured = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(null);
  const [externalUi, setExternalUi] = useState(null);
  const [selectedExternalId, setSelectedExternalId] = useState(null);
  const [selectedBusinessId, setSelectedBusinessId] = useState(null);
  const onExternalStatus = useCallback(next => setExternalUi(next), []);
  const onExternalSelect = useCallback(id => {
    setSelectedBusinessId(null);
    setSelectedExternalId(id);
    track('discovery_result_clicked', { source: 'google_places', category: search?.criteria.category });
  }, [track, search?.criteria.category]);
  const onBusinessSelect = useCallback(id => {
    setSelectedExternalId(null);
    setSelectedBusinessId(id);
    document.getElementById(`business-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    track('discovery_result_clicked', { source: 'web', category: search?.criteria.category });
  }, [track, search?.criteria.category]);
  const mapPoints = useMemo(() => [...(externalUi?.points || []), ...(search?.businesses || []).filter(b => b.position).map(b => ({ id: `web:${b.sourceId}`, ...b.position }))], [externalUi, search]);
  const onMapSelect = useCallback(id => id.startsWith('web:') ? onBusinessSelect(id.slice(4)) : onExternalSelect(id), [onBusinessSelect, onExternalSelect]);
  const mapProviders = useMemo(() => (search?.sources.helpfli.results || []).filter(p =>
    Number.isFinite(p.position?.lat) && Number.isFinite(p.position?.lng)).map(p => ({
      ...p, id: p.providerId, lat: p.position.lat, lng: p.position.lng, service: p.category,
    })), [search]);

  const run = useCallback(async values => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    const timeout = setTimeout(() => request.abort(), 12000);
    setBusy(true); setError(''); setSearch(null); setExternalUi(null); setSelectedExternalId(null); setSelectedBusinessId(null);
    track('discovery_search_submitted', { category: values.category || 'auto' });
    try {
      const result = await postDiscovery('search', values, request.signal);
      if (request.signal.aborted) return;
      setSearch({ ...result, description: values.description });
      if (result.sources.external.renderer !== 'places_ui_kit') {
        measured.current = result.searchId;
        track('discovery_results_shown', { category: result.criteria.category, resultCount: result.resultCount, status: result.status });
      }
    } catch (e) {
      if (controller.current === request) setError(e.name === 'AbortError' ? 'Wyszukiwanie trwało zbyt długo. Spróbuj ponownie.' : e.message);
    } finally {
      clearTimeout(timeout);
      if (controller.current === request) setBusy(false);
    }
  }, [track]);
  useEffect(() => {
    if (!search || !externalUi || search.sources.external.renderer !== 'places_ui_kit' || measured.current === search.searchId) return;
    measured.current = search.searchId;
    const count = search.sources.helpfli.results.length + externalUi.count + (search.businesses?.length || 0);
    const incomplete = search.sources.helpfli.status === 'unavailable' || externalUi.status === 'unavailable'
      || ['brave', 'partner'].some(key => ['unavailable', 'budget_exhausted'].includes(search.sources[key]?.status));
    track('discovery_results_shown', { category: search.criteria.category, resultCount: count, status: incomplete ? (count ? 'partial' : 'failed') : count ? 'ready' : 'no_results' });
  }, [externalUi, search, track]);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!config?.enabled || !initial || !location.state?.discovery || location.state?.discoveryAssistant) return;
    // Deferral prevents a StrictMode development remount from making two paid requests.
    const timer = setTimeout(() => run(initial), 0);
    return () => clearTimeout(timer);
    // Only the initial hand-off may auto-submit. Editing the form requires submit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config?.enabled, initial]);

  const order = provider => {
    track('discovery_contact_intent', { source: 'helpfli', category: search.criteria.category });
    nav('/create-order?source=discovery', { state: {
      discoveryEntryId: `${search.searchId}:${provider?.providerId || 'open'}`,
      direct: Boolean(provider),
      preFilled: {
        description: search.description, location: search.criteria.city,
        ...(provider ? { providerId: provider.providerId, providerName: provider.name } : {}),
        ...(search.criteria.service ? { service: `${search.criteria.categoryLabel} - ${search.criteria.serviceLabel}`,
          serviceMeta: search.criteria.serviceMeta,
          selectedCategory: { categoryId: search.criteria.category, category: search.criteria.categoryLabel,
            subcategory: search.criteria.serviceLabel, subcategorySlug: search.criteria.service, ...search.criteria.serviceMeta } } : {}),
      },
    } });
  };
  const prepareOrder = values => {
    const city = config.cities.find(c => c.id === values.city)?.label || values.city;
    const category = config.categories.find(c => c.id === values.category);
    const service = category?.services?.find(s => s.id === values.service);
    nav('/create-order?source=discovery', { state: {
      discoveryEntryId: `assistant:${globalThis.crypto.randomUUID()}:open`, direct: false,
      preFilled: { description: values.description, location: city, urgency: values.urgency || 'standard',
        ...(service ? { service: `${category.label} - ${service.label}`, serviceMeta: { tier: service.tier, offerOnlySuggested: service.offerOnlySuggested, b2b: service.b2b }, selectedCategory: {
          categoryId: category.id, category: category.label, subcategory: service.label, subcategorySlug: service.id,
          tier: service.tier, offerOnlySuggested: service.offerOnlySuggested, b2b: service.b2b } } : {}) },
    } });
  };
  return (
    <section className="mx-auto max-w-6xl space-y-7 px-4 py-8" aria-busy={busy} aria-labelledby="discovery-title">
      <Helmet><title>Znajdź pomoc w swojej okolicy | Helpfli</title><meta name="robots" content="noindex,nofollow" /><meta name="referrer" content="strict-origin-when-cross-origin" /></Helmet>
      <header className="space-y-2"><h1 id="discovery-title" className="text-2xl font-bold">Znajdź pomoc w swojej okolicy</h1><p>Opisz potrzebę, sprawdź wykonawców i wybierz sposób kontaktu.</p></header>
      {config?.enabled && <div role="group" aria-label="Sposób wyszukiwania" className="flex flex-wrap gap-3">
        <button type="button" aria-pressed={inputMode === 'manual'} onClick={() => setInputMode('manual')} className="min-h-[44px] rounded-lg border px-4 py-2">Wybierz sam</button>
        <button type="button" aria-pressed={inputMode === 'assistant'} onClick={() => setInputMode('assistant')} className="min-h-[44px] rounded-lg border border-indigo-300 px-4 py-2 text-indigo-800">Porozmawiaj z asystentem AI</button>
      </div>}
      {loading ? <p role="status">Przygotowuję wyszukiwanie…</p> : config?.enabled ? inputMode === 'assistant'
        ? <DiscoveryAssistant config={config} initial={composer} onSearch={run} onDraft={prepareOrder} busy={busy} onChange={onComposerChange} />
        : <DiscoveryForm config={config} initial={composer} onSubmit={run} busy={busy} onChange={onComposerChange} /> :
        <p role="status">Pilotaż nowego wyszukiwania jest obecnie niedostępny. <Link className="text-indigo-700 underline" to="/home?view=map">Przejdź do mapy Helpfli</Link>.</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 p-4 text-red-800">{error}</p>}
      {busy && <p role="status" aria-live="polite">Sprawdzam dostępne źródła. To może potrwać kilka sekund.</p>}
      {config?.enabled && (!search || config.externalMode === 'ui_kit' || search.sources.external.status === 'disabled') && <section aria-label="Mapa wyników Helpfli" className="space-y-3">
          <MapViewEnhanced key={search?.searchId || 'initial'} providers={mapProviders} height="h-[320px] sm:h-[440px]" recordMetrics={false} autoLocate={false} fitResults
            center={search?.criteria.center ? [search.criteria.center.lat, search.criteria.center.lng] : config.expanded ? [52, 19] : undefined}
            zoom={search?.criteria.radiusKm ? search.criteria.radiusKm <= 10 ? 11 : search.criteria.radiusKm <= 50 ? 9 : 8 : config.expanded ? 6 : 12}
            externalPoints={mapPoints} selectedExternalId={selectedBusinessId ? `web:${selectedBusinessId}` : selectedExternalId} onExternalSelect={onMapSelect}
            onSelect={order} onQuickView={p => nav(p.profileUrl)} onCompare={p => nav(p.profileUrl)} />
          <p className="text-sm text-slate-600">Niebieskie pinezki: profile Helpfli. Pomarańczowe „Z”: wizytówki zewnętrzne. Kliknij pinezkę, aby zobaczyć dane na tej stronie.</p>
          {search && mapProviders.length < search.sources.helpfli.results.length && <p className="text-xs text-slate-600">Część profili Helpfli nie ma podanej lokalizacji punktowej — są na liście, bez wymyślonych pinezek.</p>}
        </section>}
      {search && <div className="space-y-6" aria-live="polite">
        <h2 className="text-xl font-semibold">{search.criteria.serviceLabel || search.criteria.categoryLabel} · {search.criteria.city}</h2>
        {search.criteria.radiusKm && <p className="text-sm text-slate-600">{search.criteria.locationAdmin} · promień {search.criteria.radiusKm} km od {search.criteria.originMode === 'gps' ? 'przybliżonej pozycji GPS' : 'centrum miejscowości'}. Profile Helpfli dopasowujemy według lokalizacji i zapisanego zasięgu dojazdu. Firmy zewnętrzne potwierdzą obszar obsługi bezpośrednio; Google przeszukuje prostokątny obszar obejmujący wybrany promień.</p>}
        <ul aria-label="Stan źródeł wyszukiwania" className="flex flex-wrap gap-2 text-xs text-slate-600">
          {Object.entries({ helpfli: 'Helpfli', external: 'Google', brave: 'Wyszukiwarka sieciowa', partner: 'Źródło partnerskie' }).map(([key, label]) => search.sources[key] && <li key={key} className="rounded-full border px-3 py-1">{label}: {({ ok: 'wyniki dostępne', empty: 'brak dopasowań', disabled: 'niewłączone', unavailable: 'chwilowo niedostępne', budget_exhausted: 'limit', client_required: externalUi?.status === 'ok' ? 'wyniki dostępne' : externalUi?.status === 'unavailable' ? 'chwilowo niedostępne' : externalUi?.status === 'empty' ? 'brak dopasowań' : 'ładowanie' })[search.sources[key].status] || 'sprawdzanie'}</li>)}
        </ul>
        {(search.status === 'partial' && search.sources.external.renderer !== 'places_ui_kit' || externalUi?.status === 'unavailable') && <p>Wyniki są niepełne — jedno ze źródeł nie odpowiedziało lub osiągnęło limit. Możesz skorzystać z poniższych wyników.</p>}
        {search.status === 'failed' && <p role="alert">Źródła są chwilowo niedostępne. Nie oznacza to braku wykonawców. Spróbuj ponownie lub opisz zadanie.</p>}
        <section className="space-y-3" aria-labelledby="helpfli-results"><h2 id="helpfli-results" className="text-xl font-semibold">Wykonawcy Helpfli</h2>
          {search.sources.helpfli.status === 'unavailable' ? <p>Wyszukiwanie Helpfli chwilowo nie odpowiada.</p> : search.sources.helpfli.results.length === 0 ? <p>Brak dopasowanych profili Helpfli w tym obszarze.</p> :
            search.sources.helpfli.results.map(p => <article key={p.sourceId} className="space-y-3 rounded-xl border border-slate-200 p-4">
              <h3 className="text-lg font-semibold"><Link to={p.profileUrl} onClick={() => track('discovery_result_clicked', { source: 'helpfli', category: search.criteria.category })} className="text-indigo-700 underline">{p.name}</Link></h3>
              <p>{p.ratingCount > 0 ? `${p.rating}/5 · ${p.ratingCount} opinii Helpfli` : 'Brak opinii Helpfli'}</p>
              {Number.isFinite(p.distanceKm) && <p className="text-sm">Około {p.distanceKm} km w linii prostej — nie jest to czas ani odległość dojazdu.</p>}
              <ul className="list-inside list-disc text-sm text-slate-600">{p.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
              <p className="text-sm">Cena i termin do potwierdzenia z wykonawcą.</p>
              {p.relatedSources?.length > 0 && <p className="text-xs text-slate-600">Znaleziono też zgodną nazwę firmy, miasto i witrynę w źródle zewnętrznym. To powiązanie danych, nie dodatkowa weryfikacja jakości.</p>}
              <button onClick={() => order(p)} className="btn-helpfli-primary min-h-[44px] rounded-lg px-4 py-2">Zapytaj o ofertę</button>
            </article>)}
        </section>
        <BusinessResults key={search.searchId} businesses={search.businesses || []} sources={search.sources} selectedId={selectedBusinessId} onSelect={onBusinessSelect} />
        {search.sources.external.status !== 'disabled' && <section className="space-y-3" aria-labelledby="external-results">
          <h2 id="external-results" className="text-xl font-semibold">Firmy spoza Helpfli</h2>
          <p className="text-sm">Publiczne wizytówki zewnętrzne nie są profilami Helpfli i nie potwierdzają weryfikacji ani rejestracji firmy na platformie.</p>
          {search.sources.external.renderer === 'places_ui_kit' ? <ExternalPlaces key={search.searchId}
            request={search.sources.external.request} selectedId={selectedExternalId} onSelect={onExternalSelect} onStatus={onExternalStatus} /> : <>
          <p className="text-sm">Dane: <span className="font-medium">Google Maps</span>. Kolejność pochodzi ze źródła. Potwierdź zakres usługi i obszar dojazdu bezpośrednio z firmą.</p>
          {search.sources.external.status === 'budget_exhausted' ? <p>Osiągnięto limit wyszukiwania zewnętrznego. Wyniki Helpfli pozostają dostępne.</p> : search.sources.external.status === 'unavailable' ? <p>Źródło zewnętrzne chwilowo nie odpowiada.</p> : search.sources.external.results.length === 0 ? <p>Źródło zewnętrzne nie zwróciło pasujących firm.</p> :
            search.sources.external.results.map(p => <article key={p.sourceId} className="space-y-2 rounded-xl border border-slate-200 p-4">
              <h3 className="text-lg font-semibold">{p.name}</h3>{p.address && <p>{p.address}</p>}
              <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-block min-h-[44px] py-3 text-indigo-700 underline" onClick={() => track('discovery_contact_intent', { source: 'google_places', category: search.criteria.category })}>Dane kontaktowe w Google Maps</a>
              {p.attributions?.map((a, i) => <p key={i} className="text-xs">{a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer">{a.name}</a> : a.name}</p>)}
            </article>)}
          </>}
          <p className="text-sm">Uzgodnienia bezpośrednio z firmą zewnętrzną nie tworzą zlecenia ani ochrony płatności w Helpfli.</p>
          <p className="text-xs"><a href="https://maps.google.com/help/terms_maps/" target="_blank" rel="noopener noreferrer" className="underline">Warunki Google Maps</a> · <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="underline">Prywatność Google</a></p>
        </section>}
        <div className="space-y-3 border-t border-slate-200 pt-5"><h2 className="text-lg font-semibold">Co chcesz teraz zrobić?</h2>
          <p className="text-sm">Możesz samodzielnie skontaktować się z firmą zewnętrzną lub wystawić zlecenie i zebrać oferty od wykonawców Helpfli. Zarejestrowanych wykonawców zapytasz przyciskiem „Zapytaj o ofertę”.</p>
          <button onClick={() => order(null)} className="btn-helpfli-primary min-h-[48px] rounded-xl px-4 py-3">Opisz zadanie bezpłatnie</button>
          <p className="text-xs text-slate-600">To otworzy szkic do sprawdzenia. Niczego nie publikujemy ani nie wysyłamy bez zatwierdzenia; konto potwierdzisz przy wysyłaniu zlecenia.</p>
        </div>
      </div>}
      {config?.enabled && search && search.criteria.city === 'Warszawa' && ['hydraulika', 'elektryka', 'agd'].includes(search.criteria.category) && <DiscoverySignup key={search.searchId} config={config} category={search.criteria.category} />}
      <div className="flex flex-wrap gap-4 border-t border-slate-200 pt-5 text-sm"><Link to="/home?view=map" className="text-indigo-700 underline">Mapa wykonawców Helpfli</Link><Link to="/register?role=provider" className="text-indigo-700 underline">Jesteś wykonawcą? Dodaj swój profil</Link></div>
    </section>
  );
}
