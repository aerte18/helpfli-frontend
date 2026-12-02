import { useEffect, useRef, useState } from 'react';
import { loadPlacesUiKit, uiKitPoints } from '../../lib/placesUiKit';
import { placesRequestKey } from '../../utils/marketplaceSearch';

export default function ExternalPlaces({ request, onSelect, onStatus, attempt = 0, onRetry, retrying = false }) {
  const host = useRef(null);
  const [status, setStatus] = useState('loading');
  const requestKey = placesRequestKey(request);
  useEffect(() => {
    const currentRequest = JSON.parse(requestKey);
    const bounds = { south: currentRequest[1], west: currentRequest[2], north: currentRequest[3], east: currentRequest[4] };
    const nearby = currentRequest.length === 9;
    const limit = nearby ? currentRequest[5] : 5;
    let active = true;
    let element;
    let timeout;
    let revealFrame;
    const publish = next => { if (active) { setStatus(next.status); onStatus({ ...next, requestKey }); } };
    publish({ status: 'loading', count: 0, points: [] });
    const start = setTimeout(async () => {
      try {
        await loadPlacesUiKit();
        if (!active) return;
        element = document.createElement('gmp-place-search');
        element.setAttribute('selectable', '');
        element.style.cssText = 'display:block;width:100%;color-scheme:light';
        const query = document.createElement(nearby ? 'gmp-place-nearby-search-request' : 'gmp-place-text-search-request');
        query.maxResultCount = limit;
        if (nearby) {
          query.includedTypes = currentRequest[0].slice('nearby:'.length).split(',');
          query.rankPreference = 'DISTANCE';
        } else {
          query.locationRestriction = bounds;
          query.requestedLanguage = 'pl'; query.requestedRegion = 'PL';
        }
        const template = document.createElement('template');
        template.setAttribute('slot', 'details-item');
        template.innerHTML = '<gmp-place-name></gmp-place-name><gmp-place-type></gmp-place-type><gmp-place-address></gmp-place-address>';
        element.append(query, template, document.createElement('gmp-place-attribution'));
        element.addEventListener('gmp-load', () => {
          clearTimeout(timeout);
          if (!active) return;
          const places = Array.isArray(element.places) ? element.places.slice(0, limit) : [];
          publish({ status: places.length ? 'ok' : 'empty', count: places.length, points: uiKitPoints(places, bounds, limit) });
        });
        element.addEventListener('gmp-error', () => { clearTimeout(timeout); publish({ status: 'unavailable', count: 0, points: [] }); });
        element.addEventListener('gmp-select', event => {
          if (active && typeof event.place?.id === 'string') onSelect(event.place.id);
        });
        host.current.replaceChildren(element);
        revealFrame = requestAnimationFrame(() => {
          if (!active) return;
          const panel = host.current?.closest('[data-marketplace-results]');
          const scroller = panel?.firstElementChild;
          // A long Helpfli list must not leave the native Google widget outside
          // the visible scroll area while its lazy request is waiting to start.
          if (panel && scroller && getComputedStyle(panel).position === 'fixed' && panel.getBoundingClientRect().height > 0) {
            scroller.scrollTop += host.current.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 55;
          }
        });
        timeout = setTimeout(() => publish({ status: 'unavailable', count: 0, points: [] }), 12000);
        // Last property starts precisely one search, after handlers are installed.
        if (nearby) query.locationRestriction = { center: { lat: currentRequest[6], lng: currentRequest[7] }, radius: currentRequest[8] * 1000 };
        else query.textQuery = currentRequest[0];
      } catch (_) { publish({ status: 'unavailable', count: 0, points: [] }); }
    }, 0);
    return () => { active = false; clearTimeout(start); clearTimeout(timeout); cancelAnimationFrame(revealFrame); element?.remove(); };
  }, [requestKey, attempt, onSelect, onStatus]);

  return <div className="min-w-0 space-y-3">
    {status === 'loading' && <p role="status">Szukam firm zewnętrznych. Wyniki pojawią się tutaj i na mapie.</p>}
    {status === 'empty' && <p>Źródło nie zwróciło pasujących firm w tym obszarze.</p>}
    {status === 'unavailable' && <p role="status">Firm zewnętrznych nie udało się teraz wczytać. Nie oznacza to braku firm. Pozostałe funkcje Helpfli działają bez tego źródła.</p>}
    {status === 'unavailable' && onRetry && <button type="button" disabled={retrying} onClick={onRetry} className="min-h-[44px] rounded-lg border px-3 text-sm disabled:opacity-50">{retrying ? 'Ponawiam…' : 'Ponów wczytywanie Google'}</button>}
    <div ref={host} className="min-w-0" />
  </div>;
}
