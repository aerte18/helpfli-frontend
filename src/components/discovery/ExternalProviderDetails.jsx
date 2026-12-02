import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Building2 } from 'lucide-react';
import GoogleExternalDetails from './GoogleExternalDetails';
import { externalBusinessUrl, externalBusinessPhone } from '../../utils/externalBusiness';

export default function ExternalProviderDetails({ selectedId, businesses = [], onClose }) {
  const dialog = useRef(null), returnFocus = useRef(null), titleId = useId();
  const business = selectedId?.startsWith('web:') ? businesses.find(b => b.sourceId === selectedId.slice(4)) : null;
  const googleId = selectedId && !selectedId.startsWith('web:') ? selectedId : null;
  const [lastGoogleId, setLastGoogleId] = useState(null);
  useEffect(() => { if (googleId) setLastGoogleId(googleId); }, [googleId]);
  useEffect(() => {
    const element = dialog.current;
    if (selectedId && !element.open) { returnFocus.current = document.activeElement; element.showModal(); }
    if (!selectedId && element.open) { element.close(); returnFocus.current?.focus?.({ preventScroll: true }); }
  }, [selectedId]);
  useEffect(() => {
    if (!selectedId) return;
    const previous = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [Boolean(selectedId)]);
  const website = externalBusinessUrl(business?.website || business?.sourceUrl || business?.provenance?.[0]?.url);
  const phone = externalBusinessPhone(business?.phone);
  const provenance = (business?.provenance || []).slice(0, 10).flatMap(p => { const url = externalBusinessUrl(p.url); return url ? [{ ...p, url }] : []; });
  return createPortal(<dialog ref={dialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === dialog.current) onClose(); }}
    className="m-auto w-[calc(100%_-_1rem)] max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
    <div className="flex max-h-[90dvh] flex-col">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-slate-50 p-4">
        <button type="button" onClick={onClose} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border bg-white px-3 text-sm"><ArrowLeft className="h-4 w-4" aria-hidden />Wróć do wyników</button>
        <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-medium">Z · Firma zewnętrzna</span>
      </header>
      <div className="min-h-0 space-y-5 overflow-y-auto p-4 sm:p-6">
        <h2 id={titleId} className="break-words text-xl font-bold sm:text-2xl">{business?.name || 'Profil firmy zewnętrznej'}</h2>
        <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">To wynik zewnętrzny, a nie zweryfikowany profil Helpfli. Kontakt i rozliczenie ustalasz bezpośrednio z firmą; ta wizytówka nie umożliwia wysłania zlecenia przez Helpfli.</p>
        <div style={!googleId ? { display: 'none' } : undefined} className="grid min-w-0 gap-5 md:grid-cols-[minmax(250px,400px)_1fr]">
          <GoogleExternalDetails selectedId={lastGoogleId} />
          <aside className="space-y-3 text-sm text-slate-600"><h3 className="font-semibold text-slate-900">Informacje o wizytówce</h3>
            <p>Nazwa, opis, zdjęcie, adres, kontakt, godziny i opinie pochodzą z Google i są pokazywane tylko wtedy, gdy źródło je udostępnia.</p>
            <p>Opinie Google nie są opiniami Helpfli. Cenę, dostępność, zakres prac i dojazd potwierdź z firmą.</p>
          </aside>
        </div>
        {selectedId?.startsWith('web:') && (business ? <div className="grid min-w-0 gap-5 md:grid-cols-[1fr_260px]">
          <div className="min-w-0 space-y-5">
            <div className="flex items-center gap-3"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-slate-100"><Building2 aria-hidden className="h-7 w-7 text-slate-500" /></span>
              <div><p className="text-sm font-medium">{business.listingType === 'business' ? 'Wizytówka firmy ze źródła zewnętrznego' : 'Wynik z internetu — dane firmy do potwierdzenia'}</p>{business.category && <p className="text-xs text-slate-500">Wynik dla usługi: {business.category}</p>}</div>
            </div>
            <section className="space-y-2"><h3 className="font-semibold">Opis</h3>
              {business.description ? <><p className="whitespace-pre-line break-words text-sm text-slate-700">{business.description}</p><p className="text-xs text-slate-500">{business.descriptionKind === 'search_excerpt' ? 'Fragment opisu wyniku wyszukiwania — nie opis potwierdzony przez Helpfli.' : 'Opis udostępniony w źródle zewnętrznym.'}</p></>
                : <p className="text-sm text-slate-600">Źródło nie udostępniło opisu firmy. Nie uzupełniamy go automatycznie wymyśloną treścią.</p>}
            </section>
            <section className="space-y-2"><h3 className="font-semibold">Lokalizacja i zakres</h3>
              {business.address ? <p className="break-words text-sm">{business.address}</p> : <p className="text-sm text-slate-600">Brak potwierdzonego adresu.</p>}
              {business.city && <p className="text-sm text-slate-600">Miejscowość wyszukiwania: {business.city}</p>}
              <p className="text-sm text-slate-600">Zakres usług, dojazd, termin i cenę potwierdź bezpośrednio.</p>
            </section>
            <details className="rounded-xl border p-3 text-sm"><summary className="cursor-pointer py-1 font-medium">Pochodzenie i dopasowanie danych</summary>
              <p className="mt-3 text-xs text-slate-600">Dopasowanie {business.matching?.score ?? 0}/100 dotyczy zapytania, a nie jakości wykonawcy.</p>
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-slate-600">{[...(business.matching?.reasons || []), ...(business.matching?.missing || [])].map((r, i) => <li key={i}>{r}</li>)}</ul>
              <ul className="mt-3 space-y-2">{provenance.map((p, i) => <li key={i}><a className="break-all text-indigo-700 underline" href={p.url} target="_blank" rel="noopener noreferrer">{p.source}: {new URL(p.url).hostname}</a></li>)}</ul>
              {business.attribution && <p className="mt-2 text-xs text-slate-500">{business.attribution}</p>}
            </details>
          </div>
          <aside className="h-fit space-y-3 rounded-xl border bg-slate-50 p-4"><h3 className="font-semibold">Kontakt ze źródła</h3>
            {phone ? <a href={`tel:${phone}`} className="flex min-h-[44px] items-center justify-center break-all rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white">Zadzwoń: {phone}</a> : <p className="text-sm text-slate-600">Źródło nie udostępniło potwierdzonego telefonu. Nie dopisujemy numeru ani e-maila.</p>}
            {website && <a href={website} target="_blank" rel="noopener noreferrer" className="flex min-h-[44px] items-center justify-center rounded-lg border bg-white px-3 py-2 text-sm font-medium text-indigo-700">Otwórz stronę ze źródła</a>}
            <p className="text-xs text-slate-500">Kontakt ustalasz samodzielnie. Ta firma nie otrzyma zapytania przez Helpfli.</p>
          </aside>
        </div> : <p role="status">Ten wynik nie jest już dostępny. Wróć do aktualnej listy.</p>)}
      </div>
    </div>
  </dialog>, document.body);
}
