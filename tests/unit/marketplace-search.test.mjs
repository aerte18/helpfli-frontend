import test from 'node:test';
import assert from 'node:assert/strict';
import { isVerifiedProvider, isPromotedProvider, isPolishPoint, parseViewport, shouldRefreshExternal, mergeExternalResults, externalFilterNotice, pointInSearchArea, searchIdentity, externalResultsVisible, placesRequestKey, externalMapNotice, mergePlacesUi } from '../../src/utils/marketplaceSearch.js';

const criteria = { services: ['hydraulika'], center: { lat: 49.48, lng: 20.03 }, radiusKm: 20 };

test('nearby and precise requests have distinct stable identities and preserve spatial settings', () => {
  const nearby = { kind: 'nearby', includedTypes: ['plumber', 'electrician'], center: criteria.center, radiusKm: 20, maxResultCount: 20 };
  assert.equal(placesRequestKey(nearby), placesRequestKey({ ...nearby, includedTypes: ['electrician', 'plumber'] }));
  for (const change of [{ radiusKm: 30 }, { center: { lat: 50, lng: 20 } }, { includedTypes: ['plumber'] }]) assert.notEqual(placesRequestKey(nearby), placesRequestKey({ ...nearby, ...change }));
  assert.notEqual(placesRequestKey(nearby), placesRequestKey({ textQuery: 'hydraulik Nowy Targ' }));
  assert.notEqual(searchIdentity({ services: [] }), searchIdentity(criteria));
});
test('a Helpfli registration alone is neither verification nor paid promotion', () => {
  assert.equal(isVerifiedProvider({ source: 'helpfli' }), false);
  assert.equal(isPromotedProvider({ source: 'helpfli', level: 'pro' }), false);
  assert.equal(isVerifiedProvider({ verified: 'false' }), false);
  assert.equal(isVerifiedProvider({ verification: { status: 'verified' } }), true);
  assert.equal(isPromotedProvider({ promo: { highlightUntil: '2020-01-01' } }), false);
  assert.equal(isPromotedProvider({ promo: { highlightUntil: '2099-01-01' } }), true);
  assert.equal(isPromotedProvider({ _sponsored: true }), true);
});
test('view switching, sorting, card selection and small movements do not trigger another paid search', () => {
  assert.equal(shouldRefreshExternal(criteria, { ...criteria, view: 'map', sort: 'rating', selectedId: 'external' }), false);
  assert.equal(shouldRefreshExternal(criteria, { ...criteria, center: { lat: 49.481, lng: 20.031 } }), false);
  assert.equal(shouldRefreshExternal(criteria, { ...criteria, bbox: '49.30,19.75,49.66,20.31' }), false);
});
test('service, radius, significant map pan and zoom changes refresh external results', () => {
  assert.equal(shouldRefreshExternal(null, criteria), true);
  assert.equal(shouldRefreshExternal(criteria, { ...criteria, services: ['elektryka'] }), true);
  assert.equal(shouldRefreshExternal(criteria, { ...criteria, radiusKm: 30 }), true);
  assert.equal(shouldRefreshExternal(criteria, { ...criteria, center: { lat: 49.6, lng: 20.03 } }), true);
  const a = { ...criteria, bbox: '49.4,19.9,49.6,20.2' };
  assert.equal(shouldRefreshExternal(a, { ...a, bbox: '49.401,19.901,49.601,20.201' }), false);
  assert.equal(shouldRefreshExternal(a, { ...a, bbox: '49.45,19.95,49.55,20.15' }), true);
});
test('the existing map bbox uses latitude first and invalid points are not invented', () => {
  const center = parseViewport('49.4,19.9,49.6,20.2')?.center;
  assert.equal(center.lat, 49.5); assert.ok(Math.abs(center.lng - 20.05) < 1e-10);
  for (const point of [null, { lat: 0, lng: 0 }, { lat: '49', lng: 20 }]) assert.equal(isPolishPoint(point), false);
  assert.equal(isPolishPoint(criteria.center), true);
  assert.equal(parseViewport('invalid'), null);
});
test('external results cannot pretend to meet Helpfli-specific filters', () => {
  for (const data of [{ verifiedOnly: true }, { proOnly: true }, { filters: { minRating: 4 } }, { filters: { budgetMax: 500 } }, { filters: { paymentType: 'platform' } }]) assert.ok(externalFilterNotice(data));
  assert.equal(externalFilterNotice({ filters: { level: 'any', paymentType: 'any' } }), '');
});
test('external pins respect the requested radius and current viewport', () => {
  assert.equal(pointInSearchArea({ lat: 49.49, lng: 20.04 }, criteria), true);
  assert.equal(pointInSearchArea({ lat: 49.8, lng: 20.04 }, criteria), false);
  assert.equal(pointInSearchArea({ lat: 52.3, lng: 21 }, { ...criteria, bbox: '49.3,19.8,49.7,20.3' }), false);
});
test('only the current Brave result is reused, and only for the same service and locality key', () => {
  const web = { source: 'brave', sourceId: 'web' }, partner = { source: 'partner', sourceId: 'partner' };
  const previous = { braveKey: 'same', businesses: [web, partner], sources: { brave: { status: 'ok' } } };
  const next = { braveKey: 'same', braveUnchanged: true, businesses: [], sources: { brave: { status: 'disabled' } } };
  assert.deepEqual(mergeExternalResults(previous, next).businesses, [web]);
  assert.equal(mergeExternalResults(previous, { ...next, braveKey: 'different' }).businesses.length, 0);
});

test('refreshes and temporary failures retain loaded results, but never for another service or locality', () => {
  const identity = searchIdentity(criteria);
  const state = { enabled: true, data: { searchId: 'loaded' }, resultIdentity: identity, identity, blocked: '' };
  for (const status of ['ready', 'loading', 'unavailable', 'limited']) assert.equal(externalResultsVisible({ ...state, status }), true);
  for (const changes of [{ enabled: false }, { data: null }, { blocked: 'verified only' }, { identity: searchIdentity({ ...criteria, services: ['elektryka'] }) }, { identity: searchIdentity({ ...criteria, city: 'Kraków' }) }]) assert.equal(externalResultsVisible({ ...state, ...changes }), false);
});

test('identical native requests share identity, changed queries and map bounds do not', () => {
  const request = { textQuery: 'hydraulik Nowy Targ', locationRestriction: { south: 49, west: 20, north: 50, east: 21 } };
  assert.equal(placesRequestKey(request), placesRequestKey({ ...request, locationRestriction: { east: 21, west: 20, north: 50, south: 49 } }));
  assert.notEqual(placesRequestKey(request), placesRequestKey({ ...request, textQuery: 'elektryk Nowy Targ' }));
  assert.notEqual(placesRequestKey(request), placesRequestKey({ ...request, locationRestriction: { ...request.locationRestriction, north: 51 } }));
  assert.equal(placesRequestKey(null), '');
});

test('map distinguishes quotas, filters, source errors, loading and missing coordinates', () => {
  const search = { config: { enabled: true }, showResults: true, status: 'ready', data: { sources: {} } };
  assert.match(externalMapNotice({ ...search, data: { sources: { external: { status: 'budget_exhausted' } } } }, null, 0), /limit zapytań/);
  assert.match(externalMapNotice({ ...search, status: 'paused', message: 'Filtry tylko Helpfli' }, null, 0), /Filtry tylko Helpfli/);
  assert.match(externalMapNotice(search, { status: 'unavailable' }, 0), /Nie udało się/);
  assert.match(externalMapNotice({ ...search, status: 'loading' }, null, 1), /pozostają widoczne/);
  assert.match(externalMapNotice(search, { status: 'ok' }, 0), /bez współrzędnych/);
  assert.equal(externalMapNotice(search, { status: 'ok' }, 1), '');
  assert.equal(externalMapNotice({ ...search, config: { enabled: false } }, null, 0), '');
});

test('slow or failed native refresh keeps real previous points for the same query only', () => {
  const old = { status: 'ok', count: 1, points: [{ id: 'real', lat: 49.49, lng: 20.04 }], requestKey: placesRequestKey({ textQuery: 'hydraulik Nowy Targ' }) };
  const next = { status: 'loading', count: 0, points: [], requestKey: placesRequestKey({ textQuery: 'hydraulik Nowy Targ', locationRestriction: { north: 50 } }) };
  const loading = mergePlacesUi(old, next);
  assert.deepEqual(loading.points, old.points);
  assert.equal(loading.retained, true);
  assert.deepEqual(mergePlacesUi(loading, { ...next, status: 'unavailable' }).points, old.points);
  for (const status of ['empty', 'ok']) assert.deepEqual(mergePlacesUi(old, { ...next, status }).points, []);
  assert.deepEqual(mergePlacesUi(old, { ...next, requestKey: placesRequestKey({ textQuery: 'elektryk Kraków' }) }).points, []);
});
