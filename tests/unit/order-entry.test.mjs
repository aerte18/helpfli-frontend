import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveOrderEntry } from '../../src/utils/orderEntry.js';

const old = { orderType: 'direct', selectedProvider: { id: 'old-provider' }, service: 'old-service', paymentPreference: 'external', description: 'Old task' };
test('new open Discovery entry ignores an unrelated direct draft', () => {
  const result = resolveOrderEntry({ discoveryEntryId: 'search-1:open', direct: false, preFilled: { description: 'New task' } }, old);
  assert.equal(result.savedDraft, null); assert.equal(result.initialIsDirect, false);
  assert.equal(result.preFilled.description, 'New task');
});
test('new selected-provider entry uses only the explicitly selected provider', () => {
  const result = resolveOrderEntry({ discoveryEntryId: 'search-1:provider-new', direct: true, preFilled: { providerId: 'provider-new' } }, old);
  assert.equal(result.savedDraft, null); assert.equal(result.initialIsDirect, true); assert.equal(result.preFilled.providerId, 'provider-new');
});
test('refresh resumes edited values of the same Discovery entry', () => {
  const edited = { ...old, discoveryEntryId: 'search-1:provider-new', description: 'Edited task', orderType: 'open' };
  const result = resolveOrderEntry({ discoveryEntryId: 'search-1:provider-new', direct: true, preFilled: { description: 'Original task' } }, edited);
  assert.equal(result.savedDraft, edited); assert.deepEqual(result.preFilled, {}); assert.equal(result.initialIsDirect, false);
});
test('choosing another provider from the same search creates a new context', () => {
  const result = resolveOrderEntry({ discoveryEntryId: 'search-1:provider-b' }, { ...old, discoveryEntryId: 'search-1:provider-a' });
  assert.equal(result.savedDraft, null);
});
test('legacy navigation and ordinary resume keep their existing behavior', () => {
  const result = resolveOrderEntry({ direct: true, prefill: { service: 'new-service' } }, old);
  assert.equal(result.savedDraft, old); assert.equal(result.preFilled.service, 'new-service'); assert.equal(result.initialIsDirect, true);
});
test('malformed markers cannot silently discard a saved draft', () => {
  assert.equal(resolveOrderEntry({ discoveryEntryId: { arbitrary: true } }, old).savedDraft, old);
  assert.equal(resolveOrderEntry({ discoveryEntryId: 'email@example.test' }, old).savedDraft, old);
});
