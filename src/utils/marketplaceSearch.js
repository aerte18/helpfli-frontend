export function isVerifiedProvider(provider) {
  return provider?.verified === true || provider?.verification?.verified === true
    || provider?.verification?.status === 'verified' || provider?.badges?.includes?.('verified') === true;
}
export function isPromotedProvider(provider, now = Date.now()) {
  if (provider?.isSponsored === true || provider?._sponsored === true) return true;
  return ['topBadgeUntil', 'aiTopTagUntil', 'pinBoostUntil', 'highlightUntil'].some(key =>
    Number.isFinite(Date.parse(provider?.promo?.[key])) && Date.parse(provider.promo[key]) > now);
}
export function distanceKm(a, b) {
  const rad = n => n * Math.PI / 180;
  const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(Math.max(0, 1 - x)));
}
export function parseViewport(bbox) {
  const values = typeof bbox === 'string' ? bbox.split(',').map(Number) : [];
  if (values.length !== 4 || !values.every(Number.isFinite)) return null;
  const [south, west, north, east] = values;
  if (south >= north || west >= east) return null;
  return { south, west, north, east, center: { lat: (south + north) / 2, lng: (west + east) / 2 } };
}
export function externalFilterNotice({ verifiedOnly, proOnly, filters = {} }) {
  return verifiedOnly || proOnly || filters.level && filters.level !== 'any' || Number(filters.minRating) > 0
    || Number(filters.budgetMin) > 0 || Number(filters.budgetMax) > 0
    || filters.paymentType && filters.paymentType !== 'any' || filters.onlineOnly || filters.b2b || filters.instantChat
    ? 'Te filtry dotyczą potwierdzonych danych profili Helpfli. Wyniki zewnętrzne są na razie pominięte.' : '';
}
export function searchIdentity(criteria) {
  return JSON.stringify([criteria.services || [], criteria.query || '', criteria.city || '']);
}
export function externalResultsVisible({ enabled, data, resultIdentity, identity, blocked }) {
  // Loading, a timeout or a retry limit do not invalidate already loaded results.
  // A different service/locality or Helpfli-only filter does invalidate their display.
  return Boolean(enabled && data && resultIdentity === identity && !blocked);
}
export function placesRequestKey(request) {
  if (!request) return '';
  const b = request.locationRestriction || {};
  if (request.kind === 'nearby') return JSON.stringify([
    `nearby:${[...new Set(request.includedTypes || [])].sort().join(',')}`,
    b.south, b.west, b.north, b.east, Math.min(20, Math.max(1, request.maxResultCount || 20)),
    request.center?.lat, request.center?.lng, request.radiusKm,
  ]);
  return JSON.stringify([request.textQuery, b.south, b.west, b.north, b.east, request.maxResultCount || 5]);
}
export function mergePlacesUi(previous, next) {
  const sameQuery = previous?.requestKey && next.requestKey
    && JSON.parse(previous.requestKey)[0] === JSON.parse(next.requestKey)[0];
  if (sameQuery && previous.points?.length && ['loading', 'unavailable'].includes(next.status)) {
    return { ...next, points: previous.points, count: previous.count, retained: true };
  }
  return next;
}
export function externalMapNotice(search, ui, pointCount) {
  if (!search.config?.enabled) return '';
  if (search.message && search.status !== 'ready') return search.message;
  const sources = search.data?.sources || {};
  if (search.status === 'loading') return search.showResults ? 'Odświeżam firmy zewnętrzne. Dotychczasowe wyniki pozostają widoczne.' : 'Szukam firm zewnętrznych w wybranym obszarze…';
  if (Object.values(sources).some(s => s?.status === 'budget_exhausted')) return 'Osiągnięto limit zapytań do części źródeł zewnętrznych. To nie oznacza braku firm.';
  if (sources.external?.request && (!ui || ui.status === 'loading')) return ui?.retained ? 'Odświeżam zewnętrzne pinezki. Pokazujemy ostatnio wczytane wyniki.' : 'Wczytuję zewnętrzne pinezki. Mogą pojawić się z opóźnieniem.';
  if (ui?.status === 'unavailable' || Object.values(sources).some(s => s?.status === 'unavailable')) return ui?.retained ? 'Nie udało się odświeżyć źródła. Pokazujemy ostatnio wczytane pinezki.' : 'Nie udało się wczytać części źródeł zewnętrznych. To nie oznacza braku firm.';
  if (search.showResults && !pointCount) return 'Brak zewnętrznych pinezek w tym obszarze. Wyniki bez współrzędnych sprawdzisz na liście.';
  return '';
}
export function shouldRefreshExternal(previous, next) {
  if (!previous || searchIdentity(previous) !== searchIdentity(next)) return true;
  const a = parseViewport(previous.bbox), b = parseViewport(next.bbox);
  const from = a?.center || previous.center, to = b?.center || next.center;
  if (!from || !to) return previous.location?.token !== next.location?.token;
  if (a && !b) return true;
  if (!a && b) {
    const halfHeightKm = distanceKm(b.center, { lat: b.north, lng: b.center.lng });
    if (halfHeightKm > previous.radiusKm * 1.5 || halfHeightKm < previous.radiusKm * 0.65) return true;
  }
  if (!a && previous.radiusKm !== next.radiusKm) return true;
  if (a && b) {
    const ratio = (b.north - b.south) / (a.north - a.south);
    if (ratio > 1.5 || ratio < 0.65) return true;
  }
  return distanceKm(from, to) > Math.max(2, (next.radiusKm || 20) * 0.35);
}
export function mergeExternalResults(previous, next) {
  if (!next.braveUnchanged || !previous || previous.braveKey !== next.braveKey) return next;
  const retained = (previous.businesses || []).filter(b => b.source === 'brave' || b.provenance?.some(p => p.source === 'brave'));
  const businesses = [...new Map([...(next.businesses || []), ...retained].map(b => [b.sourceId, b])).values()];
  return { ...next, businesses, sources: { ...next.sources, brave: previous.sources.brave } };
}
export function isPolishPoint(point) {
  return Number.isFinite(point?.lat) && Number.isFinite(point?.lng) && point.lat >= 49 && point.lat <= 55 && point.lng >= 14 && point.lng <= 24.5;
}
export function pointInSearchArea(point, { bbox, center, radiusKm }) {
  if (!isPolishPoint(point)) return false;
  const bounds = parseViewport(bbox);
  if (bounds) return point.lat >= bounds.south && point.lat <= bounds.north && point.lng >= bounds.west && point.lng <= bounds.east;
  return !center || distanceKm(center, point) <= radiusKm;
}
