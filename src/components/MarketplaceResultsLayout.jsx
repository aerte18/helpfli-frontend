import { List, Map as MapIcon, LayoutGrid, Users } from 'lucide-react';
import ProviderCard from './ProviderCard';
import NoProviderLeadCard from './NoProviderLeadCard';
import MarketplaceExternalResults from './discovery/MarketplaceExternalResults';
import { isVerifiedProvider, isPromotedProvider } from '../utils/marketplaceSearch';
import { isExternalResource } from '../utils/externalBusiness';

export default function MarketplaceResultsLayout({ viewMode, onViewChange, mobile, expanded, onExpandedChange, toolbar, map,
  providers, visibleProviders, externalSearch, externalCount = 0, selectedExternalId, onExternalSelect, onExternalClose, onExternalStatus,
  onSelect, onQuote, onCompare, comparedIds, onClear, service, searchLocation, showAll, onShowAll, dockTop, hidePanel, areaPrompt, externalNotice, googleLoading = false }) {
  const mapMode = viewMode === 'map';
  const panelExpanded = expanded || googleLoading;
  const externalTotal = externalSearch.showResults ? (externalSearch.data?.businesses || []).filter(b => !isExternalResource(b)).length + externalCount : 0;
  const total = providers.length + externalTotal;
  return <div data-marketplace-layout className={mapMode ? 'qs-home-map-shell' : `mx-auto mt-4 grid max-w-6xl gap-6 px-4 pb-24 ${viewMode === 'split' ? 'lg:grid-cols-[1.1fr_520px]' : 'grid-cols-1'}`}>
    <div style={!mapMode ? { display: 'none' } : undefined} className="qs-home-map-shell-interactive z-30 shrink-0 border-b border-slate-200/40 bg-white/90 backdrop-blur-md">{toolbar}</div>
    <div data-marketplace-results className={mapMode
      ? `qs-home-map-shell-interactive fixed z-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl ${mobile ? 'left-0 right-0 qs-home-map-sheet max-h-[55vh]' : 'right-4 bottom-4 w-96'}`
      : 'min-w-0 space-y-3'} style={mapMode ? { top: mobile ? undefined : dockTop, display: panelExpanded && !hidePanel ? undefined : 'none' } : undefined}>
      <div className={mapMode ? 'max-h-full space-y-3 overflow-y-auto p-3' : 'space-y-3'} style={mapMode ? { maxHeight: mobile ? '50vh' : `calc(100dvh - ${dockTop + 24}px)` } : undefined}>
        {mapMode && <button type="button" disabled={googleLoading} className="sticky top-0 z-10 min-h-[44px] w-full rounded-lg border bg-white px-3 py-2 text-sm disabled:text-slate-500" onClick={() => onExpandedChange(false)}>{googleLoading ? 'Wczytuję firmy Google — za chwilę zwiniesz listę' : 'Zwiń listę wykonawców'}</button>}
        <p aria-live="polite" className="text-sm font-medium text-slate-800">Helpfli: {providers.length} · Wyniki zewnętrzne: {externalTotal}</p>
        <p className="text-xs text-slate-600">Profile Helpfli są wyróżnione. Odznaka weryfikacji i oznaczenie płatnej promocji są niezależne od samej rejestracji.</p>
        {(mapMode ? providers : visibleProviders).map(p => <div key={p.id} data-provider-source="helpfli" className="min-w-0 space-y-1">
          <div className="flex flex-wrap gap-2 text-[11px] font-medium">
            <span className="rounded-full bg-indigo-50 px-2 py-1 text-indigo-800">Profil Helpfli</span>
            {isVerifiedProvider(p) && <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-800">✓ Zweryfikowany przez Helpfli</span>}
            {isPromotedProvider(p) && <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-900">Promowany</span>}
          </div>
          <ProviderCard compact={mapMode} data={p} onSelect={() => onSelect(p)} onQuote={onQuote} onCompare={() => onCompare(p)} isCompared={comparedIds.includes(p.id)} />
        </div>)}
        {!mapMode && !showAll && providers.length > visibleProviders.length && <button type="button" className="min-h-[44px] w-full rounded-xl border bg-white px-4 py-2 text-sm" onClick={onShowAll}>Pokaż więcej profili Helpfli</button>}
        {externalSearch.config?.enabled && <MarketplaceExternalResults compact={mapMode} search={externalSearch} selectedId={selectedExternalId} onSelect={onExternalSelect} onClose={onExternalClose} onStatus={onExternalStatus} />}
        {!providers.length && <NoProviderLeadCard compact={externalTotal > 0} service={service} location={searchLocation?.label || ''} source="search_no_results" onClearFilters={onClear} />}
      </div>
    </div>
    <div data-marketplace-map className={viewMode === 'list' ? 'hidden' : mapMode ? 'qs-home-map-shell-interactive relative z-0 min-h-0 flex-1 overflow-hidden bg-slate-100' : 'relative z-0 isolate h-[520px] lg:sticky lg:top-[92px]'}>
      <div className="absolute inset-0">{map}</div>
      <div className={`pointer-events-none absolute ${areaPrompt ? 'bottom-36' : 'bottom-3'} left-3 right-3 z-[400] flex flex-col items-start gap-2 text-[11px]`}>
        {externalNotice && <p role="status" data-external-map-status className="max-w-md rounded-xl border bg-white/95 px-3 py-2 text-slate-700 shadow">{externalNotice}</p>}
        <div className="flex flex-wrap gap-2">
        <span className="rounded-full border bg-white/95 px-2 py-1 shadow">Helpfli: kolorowe profile</span>
        <span className="rounded-full border bg-white/95 px-2 py-1 shadow">Z: firma zewnętrzna, niezweryfikowana przez Helpfli</span>
        </div>
      </div>
      <div role="toolbar" aria-label="Przełącz widok" className="absolute left-14 top-3 z-[401] flex gap-1 rounded-lg border bg-white/95 p-1 shadow">
        {[['list', List, 'Pokaż listę wykonawców'], ['map', MapIcon, 'Pokaż mapę wykonawców'], ...(!mobile ? [['split', LayoutGrid, 'Pokaż listę i mapę']] : [])].map(([value, Icon, label]) =>
          <button key={value} type="button" aria-label={label} aria-pressed={viewMode === value} onClick={() => onViewChange(value)} className="grid h-10 w-10 place-items-center rounded hover:bg-indigo-50"><Icon className="h-4 w-4" aria-hidden /></button>)}
      </div>
    </div>
    <div style={viewMode !== 'list' ? { display: 'none' } : undefined} role="toolbar" aria-label="Przełącz widok" className="order-first flex justify-end gap-2">
      <button type="button" aria-label="Pokaż mapę wykonawców" className="min-h-[44px] rounded-lg border px-3" onClick={() => onViewChange('map')}>Mapa</button>
      {!mobile && <button type="button" aria-label="Pokaż listę i mapę" className="min-h-[44px] rounded-lg border px-3" onClick={() => onViewChange('split')}>Lista i mapa</button>}
    </div>
    {viewMode !== 'list' && !hidePanel && areaPrompt}
    {mapMode && !hidePanel && !panelExpanded && !areaPrompt && <button type="button" aria-expanded={panelExpanded} className={`qs-home-map-shell-interactive fixed z-[45] flex min-h-[44px] items-center gap-2 rounded-full border bg-white px-4 py-2 text-sm shadow ${mobile ? 'left-3 qs-fixed-guest-near-bottom' : 'right-4'}`} style={!mobile ? { top: dockTop + 4 } : undefined} onClick={() => onExpandedChange(!expanded)}><Users className="h-4 w-4" aria-hidden />Wyniki ({total}) +</button>}
  </div>;
}
