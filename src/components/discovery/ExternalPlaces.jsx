import { useEffect, useRef, useState } from 'react';
import { loadPlacesUiKit, uiKitPoints } from '../../lib/placesUiKit';

export default function ExternalPlaces({ request, onSelect, onStatus }) {
  const host = useRef(null);
  const [status, setStatus] = useState('loading');
  useEffect(() => {
    let active = true;
    let element;
    let timeout;
    const publish = next => { if (active) { setStatus(next.status); onStatus(next); } };
    const start = setTimeout(async () => {
      try {
        await loadPlacesUiKit();
        if (!active) return;
        element = document.createElement('gmp-place-search');
        element.setAttribute('selectable', '');
        element.style.cssText = 'display:block;width:100%;color-scheme:light';
        const query = document.createElement('gmp-place-text-search-request');
        query.maxResultCount = 5; query.locationRestriction = request.locationRestriction;
        query.requestedLanguage = 'pl'; query.requestedRegion = 'PL';
        const template = document.createElement('template');
        template.setAttribute('slot', 'details-item');
        template.innerHTML = '<gmp-place-name></gmp-place-name><gmp-place-type></gmp-place-type><gmp-place-address></gmp-place-address>';
        element.append(query, template, document.createElement('gmp-place-attribution'));
        element.addEventListener('gmp-load', () => {
          clearTimeout(timeout);
          if (!active) return;
          const places = Array.isArray(element.places) ? element.places.slice(0, 5) : [];
          publish({ status: places.length ? 'ok' : 'empty', count: places.length, points: uiKitPoints(places, request.locationRestriction || { south: 49, north: 55, west: 14, east: 24.5 }) });
        });
        element.addEventListener('gmp-error', () => { clearTimeout(timeout); publish({ status: 'unavailable', count: 0, points: [] }); });
        element.addEventListener('gmp-select', event => {
          if (active && typeof event.place?.id === 'string') onSelect(event.place.id);
        });
        host.current.replaceChildren(element);
        timeout = setTimeout(() => publish({ status: 'unavailable', count: 0, points: [] }), 12000);
        // Last property starts precisely one search, after handlers are installed.
        query.textQuery = request.textQuery;
      } catch (_) { publish({ status: 'unavailable', count: 0, points: [] }); }
    }, 0);
    return () => { active = false; clearTimeout(start); clearTimeout(timeout); element?.remove(); };
  }, [request, onSelect, onStatus]);

  return <div className="min-w-0 space-y-3">
    {status === 'loading' && <p role="status">Szukam firm zewnętrznych. Wyniki pojawią się tutaj i na mapie.</p>}
    {status === 'empty' && <p>Źródło nie zwróciło pasujących firm w tym obszarze.</p>}
    {status === 'unavailable' && <p role="status">Firm zewnętrznych nie udało się teraz wczytać. Nie oznacza to braku firm. Pozostałe funkcje Helpfli działają bez tego źródła.</p>}
    <div ref={host} className="min-w-0" />
  </div>;
}
