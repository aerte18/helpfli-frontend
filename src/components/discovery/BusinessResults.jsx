import { Building2 } from 'lucide-react';
import { isExternalResource, externalBusinessUrl } from '../../utils/externalBusiness';
export default function BusinessResults({ businesses, sources, selectedId, onSelect, compact = false }) {
  if (!businesses.length && !sources?.brave && !sources?.partner) return null;
  const active = ['brave', 'partner'].filter(s => sources?.[s] && sources[s].status !== 'disabled');
  const providers = businesses.filter(b => !isExternalResource(b)), resources = businesses.filter(isExternalResource);
  if (!active.length && !businesses.length) return null;
  return <section className="space-y-3" aria-labelledby="web-businesses-title">
    <h2 id="web-businesses-title" className="text-sm font-semibold text-slate-700">Wyniki z innych źródeł</h2>
    {active.some(s => ['unavailable', 'budget_exhausted'].includes(sources[s].status)) && <p role="status" className="text-xs text-slate-600">Część źródeł jest niedostępna lub osiągnęła limit. Nie oznacza to braku firm.</p>}
    {!businesses.length && <p className="text-sm text-slate-600">Dodatkowe źródła nie dostarczyły teraz pasujących wyników.</p>}
    <div className={`grid gap-3 ${compact ? '' : 'md:grid-cols-2'}`}>{providers.map(b => <article key={b.sourceId}
      data-provider-source="external" className={`min-w-0 rounded-xl border bg-white p-3 ${selectedId === b.sourceId ? 'border-slate-500' : 'border-slate-200'}`}>
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500"><Building2 className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <span className="text-[11px] font-medium text-slate-500">Z · Wynik zewnętrzny</span>
          <h3 className="break-words text-sm font-semibold"><button type="button" className="min-h-[44px] text-left hover:underline" onClick={() => onSelect(b.sourceId)}>{b.name}</button></h3>
          {(b.category || b.city) && <p className="truncate text-xs text-slate-500">{[b.category, b.city].filter(Boolean).join(' · ')}</p>}
          <button type="button" className="mt-2 min-h-[44px] rounded-lg border px-3 py-2 text-xs font-medium text-slate-700" onClick={() => onSelect(b.sourceId)}>Zobacz szczegóły</button>
        </div>
      </div>
    </article>)}</div>
    {resources.length > 0 && <details className="rounded-xl border p-3"><summary className="min-h-[32px] cursor-pointer text-sm font-medium">Inne strony z wynikami ({resources.length})</summary>
      <p className="my-2 text-xs text-slate-600">Katalogi, poradniki i ogłoszenia — to nie są profile pojedynczych wykonawców i nie liczymy ich jako firm.</p>
      <ul className="space-y-2">{resources.map(b => { const url = externalBusinessUrl(b.website || b.sourceUrl); return url ? <li key={b.sourceId}><a className="block min-h-[44px] py-2 text-sm text-indigo-700 underline" href={url} target="_blank" rel="noopener noreferrer">{b.name}</a></li> : null; })}</ul>
    </details>}
  </section>;
}
