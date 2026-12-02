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
