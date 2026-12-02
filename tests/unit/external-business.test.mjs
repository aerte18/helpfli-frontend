import test from 'node:test';
import assert from 'node:assert/strict';
import { externalBusinessUrl, externalBusinessPhone } from '../../src/utils/externalBusiness.js';
test('profile contact links cannot execute scripts or target local services', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,test', '/relative', 'http://localhost/a', 'http://127.0.0.1/', 'https://user:password@company.pl/', 'https://company.internal/']) assert.equal(externalBusinessUrl(value), null);
  assert.equal(externalBusinessUrl('https://company.pl/uslugi'), 'https://company.pl/uslugi');
  assert.equal(externalBusinessPhone('+48123456789'), '+48123456789');
  assert.equal(externalBusinessPhone('javascript:alert(1)'), null);
});
