export default function MarketplaceAreaPrompt({ mode, radiusKm, busy, onApply, floating = false }) {
  return <div data-map-area-action className={floating
    ? 'qs-home-map-shell-interactive fixed left-1/2 z-[46] w-[min(28rem,calc(100vw_-_1.5rem))] -translate-x-1/2 qs-fixed-guest-near-bottom rounded-xl border border-indigo-100 bg-white p-3 shadow-xl'
    : 'flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-white p-3'}>
    <p role="status" className="text-xs text-slate-600">{mode === 'map' ? 'Zmieniono obszar mapy. Wyniki nadal dotyczą poprzedniego wyszukiwania.'
      : `Wybrano promień ${radiusKm} km. Wyniki nie zostały jeszcze odświeżone.`}</p>
    <button type="button" disabled={busy} onClick={onApply} className="min-h-[44px] rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60">
      {busy ? 'Trwa wyszukiwanie…' : mode === 'map' ? 'Wyszukaj w wyznaczonym obszarze' : `Wyszukaj w promieniu ${radiusKm} km`}
    </button>
  </div>;
}
