import { useId } from 'react';
import { Search, LoaderCircle } from 'lucide-react';

export default function MarketplaceAreaPrompt({ mode, radiusKm, busy, onApply, floating = false, belowControls = false }) {
  const statusId = useId();
  const label = mode === 'map' ? 'Wyszukaj w wyznaczonym obszarze' : `Wyszukaj w promieniu ${radiusKm} km`;
  return <div data-map-area-action className={floating
    ? `qs-home-map-shell-interactive absolute left-1/2 ${belowControls ? 'top-16' : 'top-3'} z-[402] max-w-[calc(100%_-_8rem)] -translate-x-1/2`
    : 'inline-flex max-w-full'}>
    <p id={statusId} role="status" className="sr-only">{mode === 'map' ? 'Zmieniono obszar mapy. Wyniki nadal dotyczą poprzedniego wyszukiwania.'
      : `Wybrano promień ${radiusKm} km. Wyniki nie zostały jeszcze odświeżone.`}</p>
    <button type="button" disabled={busy} onClick={onApply} aria-label={busy ? 'Trwa wyszukiwanie…' : label} aria-describedby={statusId}
      className="inline-flex min-h-[44px] max-w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-xs font-medium text-slate-700 shadow-md transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:text-slate-400 sm:gap-2 sm:px-4 sm:text-sm">
      {busy ? <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-600" aria-hidden /> : <Search className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden />}
      <span className="sm:hidden">{busy ? 'Szukam…' : mode === 'map' ? 'Szukaj tutaj' : `${radiusKm} km — szukaj`}</span>
      <span className="hidden sm:inline">{busy ? 'Trwa wyszukiwanie…' : mode === 'map' ? 'Szukaj w tym obszarze' : `Szukaj w promieniu ${radiusKm} km`}</span>
    </button>
  </div>;
}
