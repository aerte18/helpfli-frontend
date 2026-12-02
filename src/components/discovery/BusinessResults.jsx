import { useState } from 'react';
export default function BusinessResults({ businesses, sources, selectedId, onSelect, compact = false }) {
  const [revealed, setRevealed] = useState({});
  if (!businesses.length && !sources?.brave && !sources?.partner) return null;
  const active = ['brave', 'partner'].filter(s => sources?.[s] && sources[s].status !== 'disabled');
  if (!active.length && !businesses.length) return null;
  return <section className="space-y-4" aria-labelledby="web-businesses-title">
    <h2 id="web-businesses-title" className="text-xl font-semibold">Firmy i strony z innych źródeł</h2>
    <p className="text-sm text-slate-600">Dopasowanie dotyczy usługi i miasta, nie oceny jakości. Te wyniki nie są powiązanymi profilami Helpfli — nie potwierdzają weryfikacji ani braku konta firmy.</p>
    {active.some(s => ['unavailable', 'budget_exhausted'].includes(sources[s].status)) && <p role="status" className="text-sm">Część dodatkowych źródeł jest niedostępna lub osiągnęła limit. Nie oznacza to braku firm.</p>}
    {!businesses.length && <p>Aktywne dodatkowe źródła nie dostarczyły teraz pasujących wyników.</p>}
    <div className={`grid gap-4 ${compact ? '' : 'md:grid-cols-2'}`}>{businesses.map(b => <article id={`business-${b.sourceId}`} key={b.sourceId} className={`min-w-0 space-y-3 rounded-xl border bg-white p-4 ${selectedId === b.sourceId ? 'border-orange-500 ring-2 ring-orange-100' : 'border-slate-200'}`}>
      <p className="text-xs font-medium text-orange-800">{b.listingType === 'business' ? 'Wizytówka zewnętrzna' : 'Wynik z internetu — dane firmy do potwierdzenia'}</p>
      <h3 className="break-words text-lg font-semibold">{b.name}</h3>
      {b.address && <p className="text-sm">{b.address}</p>}
      <p className="text-xs text-slate-500">Dopasowanie do zapytania: {b.matching?.score ?? 0}/100 — nie jest to ocena wykonawcy.</p>
      <ul className="list-inside list-disc text-sm text-slate-600">{[...(b.matching?.reasons || []), ...(b.matching?.missing || [])].map(r => <li key={r}>{r}</li>)}</ul>
      <div className="flex flex-wrap gap-3">
        {b.position && <button className="min-h-[44px] rounded-lg border px-3 py-2 text-sm" onClick={() => onSelect(b.sourceId)}>Pokaż na mapie</button>}
        <button className="min-h-[44px] rounded-lg border border-indigo-300 px-3 py-2 text-sm text-indigo-800" onClick={() => setRevealed(prev => ({ ...prev, [b.sourceId]: !prev[b.sourceId] }))}>{revealed[b.sourceId] ? 'Ukryj kontakt' : 'Pokaż dostępny kontakt'}</button>
      </div>
      {revealed[b.sourceId] && <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
        {b.phone ? <p>Telefon ze źródła: <a className="break-all text-indigo-700 underline" href={`tel:${b.phone}`}>{b.phone}</a></p> : <p>Źródło nie udostępniło potwierdzonego telefonu. Nie dopisujemy numeru ani e-maila.</p>}
        <p>Kontakt ustalasz samodzielnie. Ta firma nie otrzyma zapytania przez Helpfli.</p>
      </div>}
      <details className="text-xs text-slate-500"><summary className="cursor-pointer py-2">Pochodzenie danych</summary>
        <ul className="space-y-2">{(b.provenance || []).map((p, i) => <li key={i}><a href={p.url} target="_blank" rel="noopener noreferrer" className="break-all underline">{p.source}: {new URL(p.url).hostname}</a>{p.checkedAt && <span> · odczyt {new Date(p.checkedAt).toLocaleDateString('pl-PL')}</span>}</li>)}</ul>
        {b.attribution && <p>{b.attribution}</p>}
      </details>
    </article>)}</div>
  </section>;
}
