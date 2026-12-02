import ExternalPlaces from './ExternalPlaces';
import BusinessResults from './BusinessResults';

export default function MarketplaceExternalResults({ search, selectedId, onSelect, onStatus, compact = false }) {
  const { data, status, message } = search;
  const request = data?.sources?.external?.request;
  return <section aria-label="Wyniki zewnętrzne" className="min-w-0 space-y-3 border-t border-slate-200 pt-4">
    <h2 className="text-base font-semibold text-slate-800">Firmy zewnętrzne</h2>
    <p className="text-xs text-slate-600">Szara pinezka „Z”: źródło zewnętrzne, nie weryfikacja Helpfli. Kontakt ustalasz bezpośrednio; ta firma nie otrzyma zlecenia przez Helpfli.</p>
    {status === 'loading' && <p role="status" className="text-sm text-slate-600">{message || 'Sprawdzam źródła zewnętrzne dla wybranej usługi i obszaru…'}</p>}
    {status !== 'loading' && message && <p role="status" className="text-sm text-slate-600">{message}</p>}
    <div hidden={status !== 'ready'} className="min-w-0 space-y-4">
      {request && <div className="min-w-0 space-y-2">
        <p className="text-xs font-medium text-slate-600">Wizytówki Google — dane dostawcy, nie profile Helpfli. Do 5 wyników dla obszaru; przesuń mapę, aby sprawdzić inne miejsce.</p>
        <ExternalPlaces request={request} selectedId={selectedId?.startsWith('web:') ? null : selectedId} onSelect={onSelect} onStatus={onStatus} />
      </div>}
      <BusinessResults compact={compact} businesses={data?.businesses || []} sources={data?.sources} selectedId={selectedId?.replace(/^web:/, '')} onSelect={id => onSelect(`web:${id}`)} />
      {data && !request && ['unavailable', 'budget_exhausted'].includes(data.sources?.external?.status) && <p role="status" className="text-sm">Google jest chwilowo niedostępne lub osiągnięto limit. Pozostałe źródła nadal działają.</p>}
      {data && <p className="text-xs text-slate-500">Wyniki dotyczą wybranego obszaru. Bez pewnych współrzędnych nie pokazujemy pinezki ani odległości. Google może uwzględniać prostokąt obejmujący promień wyszukiwania. Termin, cenę i dojazd potwierdź z firmą.</p>}
    </div>
    {['unavailable', 'limited'].includes(status) && <button type="button" className="min-h-[44px] rounded-lg border px-3 text-sm" onClick={search.refresh}>Ponów źródła zewnętrzne</button>}
  </section>;
}
