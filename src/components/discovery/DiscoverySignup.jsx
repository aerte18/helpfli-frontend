import { useId, useRef, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { postDiscovery } from '../../lib/discoveryApi';

export default function DiscoverySignup({ config, category = 'hydraulika', city = 'warszawa' }) {
  const id = useId();
  const controller = useRef(null);
  const [email, setEmail] = useState('');
  const [audience, setAudience] = useState('client');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => () => controller.current?.abort(), []);
  if (!config.mail?.enabled) return null;
  async function submit(event) {
    event.preventDefault();
    const request = new AbortController(); controller.current = request;
    const timer = setTimeout(() => request.abort(), 10000);
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await postDiscovery('subscriptions', {
        email, audience, category, city, marketingConsent: consent, consentVersion: config.mail.consentVersion,
      }, request.signal);
      setMessage(result.message); setEmail('');
    } catch (e) { setError(e.name === 'AbortError' ? 'Operacja trwała zbyt długo. Spróbuj ponownie.' : e.message); }
    finally { clearTimeout(timer); setBusy(false); }
  }
  return <section className="space-y-3 rounded-xl border border-slate-200 p-4" aria-labelledby={`${id}-heading`}>
    <h2 id={`${id}-heading`} className="text-lg font-semibold">Wróć do wyników lub dołącz jako wykonawca</h2>
    <p className="text-sm text-slate-600">Kryteria: {config.categories.find(item => item.id === category)?.label || category} · Warszawa.</p>
    <form onSubmit={submit} className="space-y-3" data-clarity-mask="true">
      <label className="block text-sm" htmlFor={`${id}-audience`}>Co chcesz otrzymać?
        <select id={`${id}-audience`} value={audience} onChange={e => setAudience(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900">
          <option value="client">Link do aktualnego wyszukiwania</option><option value="provider">Zaproszenie do profilu wykonawcy</option>
        </select>
      </label>
      <label className="block text-sm" htmlFor={`${id}-email`}>Adres e-mail
        <input id={`${id}-email`} type="email" autoComplete="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-3 text-slate-900" />
      </label>
      <label className="flex items-start gap-3 text-sm" htmlFor={`${id}-consent`}>
        <input id={`${id}-consent`} type="checkbox" required={audience === 'provider'} checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 h-5 w-5 shrink-0" />
        <span>{config.mail.consentText} {audience === 'client' && '(Opcjonalnie — nie jest wymagane do otrzymania linku do wyszukiwania.)'}</span>
      </label>
      <p className="text-xs text-slate-600">Najpierw potwierdzisz adres e-mail. Link do wyszukiwania otworzy aktualne wyniki, a nie zapisaną listę firm. <Link className="underline" to="/prywatnosc">Polityka prywatności</Link>.</p>
      <p className="text-xs text-slate-600">Potwierdzenie możesz ponowić po 10 minutach, maksymalnie 3 razy dziennie na adres. Ponowny zapis lub zmiana kryteriów wymagają potwierdzenia nowego linku; wcześniejszy link potwierdzenia przestanie działać.</p>
      <button disabled={busy || (audience === 'provider' && !consent)} type="submit" className="btn-helpfli-primary min-h-[48px] rounded-lg px-4 py-3 disabled:opacity-50">{busy ? 'Zapisuję…' : 'Wyślij potwierdzenie na e-mail'}</button>
    </form>
    {message && <p role="status">{message}</p>}{error && <p role="alert" className="text-red-800">{error}</p>}
  </section>;
}
