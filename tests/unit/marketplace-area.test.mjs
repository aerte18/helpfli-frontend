import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarketplaceArea, marketplaceAreaReducer as reduce, hasPendingMarketplaceArea as pending } from '../../src/utils/marketplaceArea.js';
const intent = { center: { lat: 49.48, lng: 20.03 }, radiusKm: 20 };
test('panning and zooming only prepare a draft; the applied search does not change until the click', () => {
  const initial = createMarketplaceArea(intent), viewport = { bbox: '49.4,19.9,49.6,20.2', isUserInteraction: true };
  const draft = reduce(initial, { type: 'viewport', viewport });
  assert.equal(draft.applied, initial.applied); assert.equal(draft.revision, 0); assert.equal(pending(draft), true);
  const applied = reduce(draft, { type: 'apply' });
  assert.equal(applied.applied.bbox, viewport.bbox); assert.equal(applied.revision, 1); assert.equal(pending(applied), false);
  assert.equal(reduce(applied, { type: 'apply' }), applied);
});
test('slider changes are not applied by re-rendering, switching views or waiting', () => {
  const initial = createMarketplaceArea(intent);
  let state = initial;
  for (const radiusKm of [30, 50, 75, 100]) state = reduce(state, { type: 'radius', radiusKm });
  assert.equal(state.applied, initial.applied); assert.equal(state.applied.radiusKm, 20); assert.equal(state.draft.radiusKm, 100);
  assert.equal(state.revision, 0); assert.equal(pending(state), true);
  state = reduce(state, { type: 'apply' });
  assert.equal(state.applied.radiusKm, 100); assert.equal(state.applied.bbox, null); assert.equal(state.revision, 1);
});
test('changing the radius after a map search requires a click, even at the previous numeric radius', () => {
  let state = reduce(createMarketplaceArea(intent), { type: 'viewport', viewport: { bbox: '49.4,19.9,49.6,20.2', isUserInteraction: true } });
  state = reduce(state, { type: 'apply' }); const previous = state.applied;
  state = reduce(state, { type: 'radius', radiusKm: 20 });
  assert.equal(state.applied, previous); assert.equal(pending(state), true);
  state = reduce(state, { type: 'apply' }); assert.equal(state.applied.bbox, null);
});
test('programmatic recentering and resize never prepare a paid search', () => {
  const state = createMarketplaceArea(intent);
  assert.equal(reduce(state, { type: 'viewport', viewport: { bbox: '49,19,50,20', isUserInteraction: false } }), state);
});
test('manual town selection and renewed tokens are applied only after confirmation', () => {
  const initial = createMarketplaceArea(intent), location = { center: intent.center, token: 'new-token' };
  const staged = reduce(initial, { type: 'location', center: intent.center, location });
  assert.equal(staged.applied, initial.applied); assert.equal(pending(staged), true);
  const applied = reduce(staged, { type: 'apply' }); assert.equal(applied.applied.location.token, 'new-token');
  const typing = reduce(applied, { type: 'locationText' }); assert.equal(typing.draft.location, null); assert.equal(typing.applied.location.token, 'new-token');
});
test('GPS resolution preserves a radius draft; clear drops unapplied changes', () => {
  let state = reduce(createMarketplaceArea(), { type: 'radius', radiusKm: 60 });
  state = reduce(state, { type: 'resolved', center: intent.center });
  assert.equal(state.applied.radiusKm, 20); assert.equal(state.draft.radiusKm, 60); assert.equal(pending(state), true);
  state = reduce(state, { type: 'clear' }); assert.equal(state.draft.radiusKm, 20); assert.equal(pending(state), false);
  assert.equal(reduce(state, { type: 'radius', radiusKm: NaN }), state);
});
