import { useEffect, useRef, useState } from 'react';
import { loadPlacesUiKit } from '../../lib/placesUiKit';

export default function GoogleExternalDetails({ selectedId }) {
  const host = useRef(null), request = useRef(null), previous = useRef(null), count = useRef(0);
  const previousStatus = useRef('idle');
  const [status, setStatus] = useState('idle');
  useEffect(() => {
    if (!selectedId || !/^[a-zA-Z0-9_-]{1,256}$/.test(selectedId)) return;
    if (previous.current === selectedId) { setStatus(previousStatus.current); return; }
    if (count.current >= 5) { setStatus('limited'); return; }
    let active = true, timer, start;
    setStatus('loading');
    host.current?.replaceChildren();
    start = setTimeout(async () => {
      try {
        await loadPlacesUiKit();
        if (!active) return;
        const element = document.createElement('gmp-place-details');
        element.style.cssText = 'display:block;width:100%;max-width:400px;color-scheme:light';
        const query = document.createElement('gmp-place-details-place-request');
        element.append(query);
        for (const tag of ['gmp-place-name', 'gmp-place-type', 'gmp-place-media', 'gmp-place-address', 'gmp-place-summary', 'gmp-place-phone-number', 'gmp-place-website', 'gmp-place-opening-hours', 'gmp-place-rating', 'gmp-place-reviews', 'gmp-place-attribution']) element.append(document.createElement(tag));
        element.addEventListener('gmp-load', () => { clearTimeout(timer); if (active) { previousStatus.current = 'ready'; setStatus('ready'); } });
        element.addEventListener('gmp-error', () => { clearTimeout(timer); if (active) { previousStatus.current = 'unavailable'; setStatus('unavailable'); } });
        host.current.replaceChildren(element); request.current = query;
        previous.current = selectedId; previousStatus.current = 'loading'; count.current++;
        timer = setTimeout(() => { if (active) { previousStatus.current = 'unavailable'; setStatus('unavailable'); } }, 12000);
        query.place = selectedId;
      } catch { if (active) setStatus('unavailable'); }
    }, 0);
    return () => { active = false; clearTimeout(start); clearTimeout(timer); };
  }, [selectedId]);
  // Keep the last native widget mounted while the dialog is closed: reopening it is free of a new details request.
  return <div className="min-w-0 space-y-3" aria-label="Szczegóły firmy z Google">
    {status === 'loading' && <p role="status" className="text-sm">Wczytuję dane firmy z Google…</p>}
    {status === 'limited' && <p role="status" className="text-sm">Osiągnięto limit 5 podglądów Google w tej sesji. Możesz nadal przeglądać listę i profile Helpfli.</p>}
    {status === 'unavailable' && <p role="status" className="text-sm">Nie udało się teraz pobrać szczegółów. Nie oznacza to braku firmy. Wróć do listy, aby sprawdzić inne wyniki.</p>}
    <div hidden={['limited', 'unavailable'].includes(status)} ref={host} className="min-w-0" />
  </div>;
}
