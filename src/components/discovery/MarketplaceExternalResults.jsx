import ExternalPlaces from './ExternalPlaces';
import BusinessResults from './BusinessResults';
import ExternalProviderDetails from './ExternalProviderDetails';
import { useCallback } from 'react';

export default function MarketplaceExternalResults({ search, selectedId, onSelect, onClose, onStatus, compact = false }) {
  const { data, status, message } = search;
  const request = data?.sources?.external?.request;
  const selectBusiness = useCallback(id => onSelect(`web:${id}`), [onSelect]);
  return <section aria-label="Wyniki zewnętrzne" className="min-w-0 space-y-3 border-t border-slate-200 pt-4">
    <h2 className="text-base font-semibold text-slate-800">Firmy zewnętrzne</h2>
    <p className="text-xs text-slate-600">Szare „Z” oznacza źródło zewnętrzne. Kliknij wizytówkę, aby zobaczyć profil i dostępny kontakt.</p>
    {status === 'loading' && <p role="status" className="text-sm text-slate-600">{message || 'Sprawdzam firmy zewnętrzne w wybranym obszarze…'}</p>}
    {status !== 'loading' && message && <p role="status" className="text-sm text-slate-600">{message}</p>}
    {search.showResults && ['loading', 'unavailable', 'limited'].includes(status) && <p className="text-xs text-slate-600">Nadal pokazujemy ostatnio wczytane wyniki. Odświeżenie nie zostało jeszcze zakończone.</p>}
    <div hidden={!search.showResults} className="min-w-0 space-y-4">
      {request && <div className="min-w-0 space-y-2">
        <p className="text-xs font-medium text-slate-600">{request.kind === 'nearby'
          ? 'Firmy w okolicy — do 20 wyników Google z wybranych branż. To przegląd, nie pełny katalog. Wybierz kategorię, aby wyszukać konkretną usługę.'
          : 'Wizytówki Google — do 5 wyników dla wyszukanego obszaru.'}</p>
        <ExternalPlaces request={request} attempt={search.placesAttempt || 0} onRetry={search.refresh} retrying={status === 'loading'} onSelect={onSelect} onStatus={onStatus} />
      </div>}
      <BusinessResults compact={compact} businesses={data?.businesses || []} sources={data?.sources} selectedId={selectedId?.replace(/^web:/, '')} onSelect={selectBusiness} />
      {data && !request && ['unavailable', 'budget_exhausted'].includes(data.sources?.external?.status) && <p role="status" className="text-sm">Google jest chwilowo niedostępne lub osiągnięto limit. Pozostałe źródła nadal działają.</p>}
      {data && <p className="text-xs text-slate-500">Bez pewnych współrzędnych nie pokazujemy pinezki ani odległości. {request?.kind === 'nearby'
        ? 'Google szuka w okręgu: wokół lokalizacji lub obejmującym zatwierdzony widok mapy. Pinezki ograniczamy do wybranego obszaru.'
        : 'Google może uwzględniać prostokąt obejmujący promień wyszukiwania.'} Termin, cenę i dojazd potwierdź z firmą.</p>}
    </div>
    {['unavailable', 'limited'].includes(status) && <button type="button" className="min-h-[44px] rounded-lg border px-3 text-sm" onClick={search.refresh}>Ponów źródła zewnętrzne</button>}
    <ExternalProviderDetails selectedId={selectedId} businesses={data?.businesses || []} onClose={onClose} />
  </section>;
}
