import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { postDiscovery } from '../lib/discoveryApi';
import { clearDiscoveryToken, getDiscoveryToken } from '../utils/discoveryToken';

export default function DiscoveryEmailAction() {
  const { pathname } = useLocation();
  const action = pathname.includes('unsubscribe') ? 'unsubscribe' : 'confirm';
  const [token] = useState(getDiscoveryToken);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function submit() {
    const request = new AbortController(); controller.current = request;
    const timer = setTimeout(() => request.abort(), 10000);
    setBusy(true); setError('');
    try {
      const result = await postDiscovery(`subscriptions/${action}`, { token }, request.signal);
      setMessage(result.message); clearDiscoveryToken();
    } catch (e) { setError(e.name === 'AbortError' ? 'Operacja trwała zbyt długo. Spróbuj ponownie.' : e.message); }
    finally { clearTimeout(timer); setBusy(false); }
  }
  return <section className="mx-auto max-w-xl space-y-5 px-4 py-10" aria-labelledby="discovery-email-title">
    <Helmet><title>Ustawienia wiadomości | Helpfli</title><meta name="robots" content="noindex,nofollow" /><meta name="referrer" content="no-referrer" /></Helmet>
    <h1 id="discovery-email-title" className="text-2xl font-bold">{action === 'confirm' ? 'Potwierdź zamówione wiadomości' : 'Wyłącz wiadomości'}</h1>
    {!token ? <p role="alert">Brakuje prawidłowego linku. Otwórz link z otrzymanej wiadomości.</p> : message ? <p role="status">{message}</p> : <>
      <p>{action === 'confirm' ? 'Potwierdź adres, jeśli to Ty zamówiłeś wiadomości Helpfli. Zatwierdzisz zakres oraz kryteria wskazane w otrzymanym e-mailu.' : 'Możesz zakończyć wiadomości z tego zgłoszenia bez logowania. Ponowny zapis będzie wymagał nowego potwierdzenia adresu.'}</p>
      <button onClick={submit} disabled={busy} className="btn-helpfli-primary min-h-[48px] rounded-xl px-5 py-3 disabled:opacity-50">{busy ? 'Zapisuję…' : action === 'confirm' ? 'Potwierdzam adres e-mail' : 'Wyłącz wiadomości'}</button>
    </>}
    {error && <p role="alert">{error}</p>}
    <Link to="/find" className="block text-indigo-700 underline">Przejdź do wyszukiwania</Link>
  </section>;
}
