import { useEffect, useRef, useState } from 'react';
import { apiUrl } from '../../lib/apiUrl';

const JOB_LABELS = { queued: 'Oczekujące', sending: 'Próba wysyłki', sent: 'Przyjęte przez transport', delivered: 'Doręczone', bounced: 'Odrzucone przez pocztę', complained: 'Skargi spam', suppressed: 'Zatrzymane', failed: 'Błędy przed wysyłką', unknown: 'Wynik niepotwierdzony' };
const FUNNEL_LABELS = { discovery_search_submitted: 'Wysłane wyszukiwanie', discovery_results_shown: 'Pokazane wyniki', discovery_result_clicked: 'Otwarcie wyniku', discovery_contact_intent: 'Kliknięcie kontaktu / zapytania' };

export default function DiscoveryAdminStatus() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const current = useRef(null);
  useEffect(() => {
    const request = new AbortController(); current.current = request;
    const timeout = setTimeout(() => request.abort(), 10000);
    setLoading(true); setError('');
    const token = localStorage.getItem('token');
    fetch(apiUrl('/api/discovery/admin/status'), {
      signal: request.signal, headers: { Authorization: `Bearer ${token || ''}` },
    }).then(async response => {
      if (!response.ok) throw new Error(response.status === 404 ? 'Moduł Discovery nie jest jeszcze dostępny na tym backendzie.' : 'Nie udało się odczytać statusu Discovery.');
      const body = await response.json();
      if (!request.signal.aborted) setData(body);
    }).catch(e => {
      if (current.current === request) setError(e.name === 'AbortError' ? 'Odczyt statusu trwał zbyt długo.' : e.message);
    }).finally(() => { clearTimeout(timeout); if (current.current === request) setLoading(false); });
    return () => { current.current = null; request.abort(); clearTimeout(timeout); };
  }, [refresh]);
  const settings = data?.configuration;
  return <section className="space-y-4 rounded-2xl border bg-white p-3 sm:p-4" aria-labelledby="discovery-admin-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="discovery-admin-heading" className="font-semibold">Discovery — pilotaż i wiadomości</h2>
      <button type="button" className="min-h-[40px] rounded-lg border px-3 py-2 text-sm disabled:opacity-50" disabled={loading} onClick={() => setRefresh(n => n + 1)}>{loading ? 'Odczytuję…' : 'Odśwież status'}</button>
    </div>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {data && settings && <>
      <p className="text-sm">Wyszukiwanie: {settings.enabled ? 'włączone' : 'wyłączone'} · Źródło zewnętrzne: {settings.externalEnabled ? 'włączone' : 'wyłączone'} · E-mail: {settings.mailEnabled ? 'tryb testowy' : 'wyłączony'}. Kampanie produkcyjne pozostają niedostępne.</p>
      {settings.additionalSources && <p className="text-sm">Brave: {settings.additionalSources.brave ? 'skonfigurowane' : 'niewłączone'} · Partner: {settings.additionalSources.partner ? 'skonfigurowany' : 'niewłączony'} · Odczyt stron: {settings.additionalSources.websiteEnrichment ? 'ograniczona allowlista' : 'wyłączony'} · Model: {settings.additionalSources.intentModel ? 'skonfigurowany' : 'tryb regułowy'}.</p>}
      {data.quotaUsage?.bySource && <ul className="flex flex-wrap gap-3 text-xs text-slate-600" aria-label="Limity poszczególnych źródeł">{data.quotaUsage.bySource.map(row => <li key={row.source}>{row.source}: dziś {row.daily}, miesiąc {row.monthly}</li>)}</ul>}
      <div className="grid gap-3 sm:grid-cols-3 text-sm">
        <p>Rezerwacje wyszukiwania dziś (UTC): <strong>{data.quotaUsage?.dailyRequests || 0} / {settings.limits.dailyRequests}</strong></p>
        <p>Rezerwacje w miesiącu (UTC): <strong>{data.quotaUsage?.monthlyRequests || 0} / {settings.limits.monthlyRequests}</strong></p>
        <p>Zablokowane adresy: <strong>{data.blockedRecipients || 0}</strong></p>
      </div>
      <p className="text-xs text-slate-600">Liczniki obejmują rezerwacje prób, także zakończonych błędem. W UI Kit to zgody na wyszukiwanie, nie wszystkie wywołania SDK lub szczegółów. To nie jest kwota rozliczenia dostawcy — wymagane są również kwoty API u dostawcy. Zero w limicie oznacza brak konfiguracji.</p>
      {data.staleSending > 0 && <p role="alert" className="rounded-lg border border-amber-300 p-3 text-sm">{data.staleSending} prób pozostaje w stanie wysyłki ponad 15 minut. Sprawdź log transportu i webhooki; nie ponawiaj ich automatycznie.</p>}
      <details className="space-y-2"><summary className="cursor-pointer text-sm font-medium">Konfiguracja i warunki uruchomienia</summary>
        <ul className="space-y-2 text-sm">{settings.checks.map(check => <li key={check.id}><strong>{check.ok ? 'Skonfigurowano' : 'Brak'}:</strong> {check.label} <span className="text-xs text-slate-500">({check.setting})</span></li>)}</ul>
        <p className="text-xs text-slate-600">{settings.note}</p>
      </details>
      <div className="grid gap-5 md:grid-cols-2">
        <div><h3 className="mb-2 text-sm font-semibold">Stan kolejki i doręczeń</h3>
          {data.jobs.length ? <ul className="space-y-1 text-sm">{data.jobs.map(row => <li key={row._id}>{JOB_LABELS[row._id] || row._id}: <strong>{row.count}</strong></li>)}</ul> : <p className="text-sm text-slate-600">Nie zapisano jeszcze zadań wysyłki.</p>}
        </div>
        <div><h3 className="mb-2 text-sm font-semibold">Zdarzenia wyszukiwania — ostatnie 24 godziny</h3>
          {data.funnel.events.length ? <ul className="space-y-1 text-sm">{data.funnel.events.map(row => <li key={row._id}>{FUNNEL_LABELS[row._id] || row._id}: <strong>{row.count}</strong></li>)}</ul> : <p className="text-sm text-slate-600">Brak zmierzonych zdarzeń.</p>}
          <p className="mt-2 text-xs text-slate-600">To liczba zdarzeń, nie unikalnych klientów ani ukończonych zleceń. Pomiar wymaga zgody analitycznej.</p>
        </div>
      </div>
    </>}
  </section>;
}
