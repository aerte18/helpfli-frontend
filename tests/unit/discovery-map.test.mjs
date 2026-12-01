import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { uiKitPoints } from '../../src/lib/placesUiKit.js';
test('UI Kit contributes only id and real coordinates to our map, not Google names/phone/reviews', () => {
  assert.deepEqual(uiKitPoints([{ id: 'real-place', displayName: 'Private to Google component', phone: '123456789', location: { lat: () => 52.23, lng: () => 21.01 } }]), [{ id: 'real-place', lat: 52.23, lng: 21.01 }]);
});
test('no fabricated pins for missing, invalid or outside-pilot coordinates', () => {
  assert.deepEqual(uiKitPoints([{ id: 'none' }, { id: 'nan', location: { lat: NaN, lng: 21 } }, { id: 'outside', location: { lat: 50, lng: 21 } }, { id: 'x<script>', location: { lat: 52.23, lng: 21.01 } }]), []);
});
test('map preserves source order, deduplicates ids and never grows beyond 5 markers', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ id: `place-${i}`, location: { lat: 52.23, lng: 21.01 } }));
  assert.equal(uiKitPoints(items).length, 5);
  assert.deepEqual(uiKitPoints([items[0], items[0], items[1]]).map(p => p.id), ['place-0', 'place-1']);
});
test('search sends only its origin to Google so website-restricted API keys work', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const search = config.headers.find(rule => rule.source === '/find');
  assert.equal(search.headers.find(header => header.key === 'Referrer-Policy')?.value, 'strict-origin-when-cross-origin');
  const page = readFileSync(new URL('../../src/pages/Discovery.jsx', import.meta.url), 'utf8');
  assert.match(page, /name="referrer" content="strict-origin-when-cross-origin"/);
});
test('email confirmation and unsubscribe keep token-protecting no-referrer policy', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const email = config.headers.find(rule => rule.source === '/find/(confirm|unsubscribe)');
  assert.equal(email.headers.find(header => header.key === 'Referrer-Policy')?.value, 'no-referrer');
  const page = readFileSync(new URL('../../src/pages/DiscoveryEmailAction.jsx', import.meta.url), 'utf8');
  assert.match(page, /name="referrer" content="no-referrer"/);
});
