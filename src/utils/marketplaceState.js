import { isPolishPoint, parseViewport } from './marketplaceSearch.js';
import { SERVICES_CATALOG } from '../constants/servicesCatalog.js';
export function serviceDisplayName(value = '') {
  for (const category of SERVICES_CATALOG) {
    if (category.id === value) return category.label;
    const service = category.children?.find(s => s.slug === value);
    if (service) return service.label;
  }
  return String(value).slice(0, 100).replace(/[-_]/g, ' ');
}
export function readMarketplaceState(search = '') {
  const p = new URLSearchParams(search), n = key => Number(p.get(key));
  const services = (p.get('services') || p.get('service') || '').split(',').filter(s => /^[a-zA-Z0-9_-]{1,120}$/.test(s)).slice(0, 12);
  const center = p.has('lat') && p.has('lng') && isPolishPoint({ lat: n('lat'), lng: n('lng') }) ? { lat: n('lat'), lng: n('lng'), ...(p.get('city') ? { label: p.get('city').slice(0, 100) } : {}) } : null;
  const bounds = parseViewport(p.get('bbox'));
  const bbox = bounds && isPolishPoint({ lat: bounds.south, lng: bounds.west }) && isPolishPoint({ lat: bounds.north, lng: bounds.east }) ? p.get('bbox') : null;
  const filters = {};
  for (const key of ['level', 'paymentType']) if (p.get(key)) filters[key] = p.get(key).slice(0, 30);
  for (const key of ['minRating', 'budgetMin', 'budgetMax']) if (p.has(key) && Number.isFinite(n(key)) && n(key) >= 0) filters[key] = n(key);
  if (p.get('instantChat') === '1') filters.instantChat = true;
  const query = p.get('search') || p.get('q') || p.get('query'); if (query) filters.search = query.slice(0, 200);
  return { services, filters, verifiedOnly: p.get('verified') === '1', proOnly: p.get('pro') === '1', sortBy: p.get('sort') || 'default', viewMode: ['map', 'list', 'split'].includes(p.get('view')) ? p.get('view') : 'split', intent: { ...(center ? { center } : {}), ...(bbox ? { bbox } : {}), city: p.get('city')?.slice(0, 100) || '', radiusKm: n('radius') || 20 } };
}
export function writeMarketplaceState(search, { services, filters, area, viewMode, verifiedOnly, proOnly, sortBy }) {
  const p = new URLSearchParams(search);
  for (const key of ['service','services','search','q','query','lat','lng','city','radius','bbox','view','verified','pro','sort','level','minRating','budgetMin','budgetMax','paymentType','instantChat']) p.delete(key);
  if (services.length) p.set('service', services[0]); if (services.length > 1) p.set('services', services.join(','));
  if (area.center) { p.set('lat', String(Math.round(area.center.lat * 1000) / 1000)); p.set('lng', String(Math.round(area.center.lng * 1000) / 1000)); if (area.center.label) p.set('city', area.center.label); }
  p.set('radius', String(area.radiusKm)); if (area.bbox) p.set('bbox', area.bbox);
  p.set('view', viewMode); if (verifiedOnly) p.set('verified', '1'); if (proOnly) p.set('pro', '1'); if (sortBy !== 'default') p.set('sort', sortBy);
  for (const key of ['search','level','minRating','budgetMin','budgetMax','paymentType']) if (filters[key]) p.set(key, String(filters[key]));
  if (filters.instantChat) p.set('instantChat','1');
  return p;
}
