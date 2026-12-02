import { useCallback, useEffect, useRef, useState } from 'react';
import { useDiscoveryConfig } from './useDiscoveryConfig';
import { postDiscovery } from '../lib/discoveryApi';
import { shouldRefreshExternal, mergeExternalResults, parseViewport, externalFilterNotice, searchIdentity, externalResultsVisible } from '../utils/marketplaceSearch';

export function useMarketplaceExternalSearch({ services, query, center, bbox, radiusKm, location, city, verifiedOnly, proOnly, filters, areaRevision = 0, areaPending = false }) {
  const { config } = useDiscoveryConfig();
  const [state, setState] = useState({ status: 'idle', data: null, message: '' });
  const [retry, setRetry] = useState(0);
  const previous = useRef(null), currentData = useRef(null), lastAttempt = useRef(0), sessionRequests = useRef([]), retryVersion = useRef(0);
  const serviceKey = JSON.stringify([...new Set(services || [])].sort());
  const appliedRevision = useRef(areaRevision);
  const lat = center?.lat, lng = center?.lng, token = location?.token;
  const blocked = externalFilterNotice({ verifiedOnly, proOnly, filters });
  const identity = searchIdentity({ services: JSON.parse(serviceKey), query: query || '', city: city || '' });
  useEffect(() => {
    if (!config?.enabled) {
      currentData.current = null; previous.current = null;
      setState(s => s.status === 'idle' && !s.data ? s : { status: 'idle', data: null, message: '' });
      return;
    }
    const force = retry !== retryVersion.current || areaRevision !== appliedRevision.current;
    retryVersion.current = retry;
    const criteria = { services: JSON.parse(serviceKey), query: query || '', ...(bbox ? { bbox } : center ? { center: { lat, lng } } : {}), radiusKm,
      ...(token && !bbox ? { location: { token } } : {}), ...(city ? { city } : {}) };
    if (blocked) { setState(s => ({ ...s, status: 'paused', message: blocked })); return; }
    if (areaPending) { setState(s => ({ ...s, status: s.data ? 'ready' : 'paused', message: s.data ? '' : 'Zatwierdź obszar, aby rozpocząć wyszukiwanie zewnętrzne.' })); return; }
    if (!criteria.services.length && !criteria.query.trim()) { setState(s => ({ ...s, status: 'paused', message: 'Wybierz usługę w dotychczasowych filtrach. Profile Helpfli możesz przeglądać od razu.' })); return; }
    if (!bbox && !center && !token && !city) { setState(s => ({ ...s, status: 'paused', message: 'Ustaw lokalizację w filtrach lub przybliż i przesuń mapę.' })); return; }
    const viewport = parseViewport(bbox);
    if (viewport && (viewport.north - viewport.south > 1.8 || viewport.east - viewport.west > 3)) {
      setState(s => ({ ...s, status: 'paused', message: 'Przybliż mapę — źródeł zewnętrznych nie odpytujemy dla całej Polski naraz.' })); return;
    }
    if (!force && !shouldRefreshExternal(previous.current, criteria)) {
      setState(s => ({ ...s, status: s.data ? 'ready' : s.status, message: '' })); return;
    }
    if (sessionRequests.current.length >= 12) { setState(s => ({ ...s, status: 'limited', message: 'Osiągnięto limit 12 odświeżeń źródeł zewnętrznych w tej sesji. Profile Helpfli nadal działają.' })); return; }
    const now = Date.now(), recent = sessionRequests.current.filter(t => now - t < 60000);
    const wait = Math.max(900, lastAttempt.current + 5000 - now, recent.length >= 5 ? recent[0] + 60000 - now : 0);
    const controller = new AbortController(); let timeout, timedOut = false, active = true;
    setState(s => ({ ...s, status: 'loading', message: wait > 1500 ? 'Źródła zewnętrzne odświeżą się po krótkiej przerwie, aby ograniczyć koszty zapytań.' : '' }));
    const timer = setTimeout(async () => {
      lastAttempt.current = Date.now(); sessionRequests.current.push(lastAttempt.current);
      timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 12000);
      try {
        const result = await postDiscovery('marketplace', { ...criteria, ...(currentData.current?.braveKey ? { braveKey: currentData.current.braveKey } : {}) }, controller.signal);
        if (!active || controller.signal.aborted) return;
        if (!result.searchId) { setState(s => ({ ...s, status: 'paused', message: result.message || 'Doprecyzuj usługę i lokalizację.' })); return; }
        previous.current = criteria;
        appliedRevision.current = areaRevision;
        const merged = mergeExternalResults(currentData.current, result); currentData.current = merged;
        setState({ status: 'ready', data: merged, resultIdentity: identity, placesAttempt: retry, message: '' });
      } catch (e) {
        if (!active) return;
        if (!controller.signal.aborted) setState(s => ({ ...s, status: 'unavailable', message: e.message || 'Źródła zewnętrzne chwilowo nie odpowiadają. Profile Helpfli nadal działają.' }));
        else if (timedOut) setState(s => ({ ...s, status: 'unavailable', message: 'Źródła zewnętrzne odpowiadały zbyt długo. Profile Helpfli nadal działają.' }));
      } finally { clearTimeout(timeout); }
    }, wait);
    return () => { active = false; controller.abort(); clearTimeout(timer); clearTimeout(timeout); };
    // View mode, sorting and provider-card selection intentionally never trigger paid requests.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config?.enabled, serviceKey, query, lat, lng, bbox, radiusKm, token, city, blocked, retry, areaRevision, areaPending]);
  const refresh = useCallback(() => { previous.current = null; setRetry(n => n + 1); }, []);
  const showResults = externalResultsVisible({ enabled: config?.enabled, data: state.data, resultIdentity: state.resultIdentity, identity, blocked });
  return { ...state, config, refresh, showResults };
}
