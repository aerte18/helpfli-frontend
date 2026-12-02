import { expect, test, Page } from '@playwright/test';
import { createRequire } from 'node:module';
const backendRequire = createRequire(new URL('../../../backend/package.json', import.meta.url));
const { publicConfig } = backendRequire('./discovery/config');
const town = { id: 'simc:0961538', label: 'Nowy Targ', admin: 'nowotarski, MAŁOPOLSKIE', center: { lat: 49.4775, lng: 20.032 }, token: 'test-location-token' };
const own = { _id: '012345678901234567890123', name: 'Firma Helpfli Testowa', service: 'Hydraulika', allServices: ['Hydraulika'], lat: 49.48, lng: 20.03, verified: true, rating: 4.8, promo: { highlightUntil: '2099-01-01T00:00:00Z' } };
const browserErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => { const errors: string[] = []; browserErrors.set(page, errors); page.on('pageerror', error => errors.push(error.message)); });
test.afterEach(({ page }) => { expect(browserErrors.get(page)).toEqual([]); });
async function prepare(page: Page, options: { enabled?: boolean; failure?: boolean; deniedGps?: boolean; empty?: boolean } = {}) {
  const requests: any[] = [], native: URL[] = [], ai: any[] = [];
  const saved = { ...process.env };
  let config;
  try { Object.assign(process.env, { DISCOVERY_ENABLED: '1', DISCOVERY_EXPANDED_ENABLED: '1' }); config = { ...publicConfig(), enabled: options.enabled !== false, externalMode: 'ui_kit', locationsEnabled: true, mail: { enabled: false } }; }
  finally { process.env = saved; }
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['127.0.0.1', 'localhost'].includes(url.hostname) || url.pathname.startsWith('/api/')) return route.continue();
    return route.abort();
  });
  await page.addInitScript(({ denied }) => {
    localStorage.setItem('qs_consent_v2', JSON.stringify({ necessary: true, analytics: false, marketing: false, preferences: false, updatedAt: new Date().toISOString(), version: 2 }));
    sessionStorage.setItem('helpfli.founding_popup.shown_this_session', '1');
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: (ok: any, fail: any) => denied ? fail({ code: 1 }) : ok({ coords: { latitude: 49.4775, longitude: 20.032 } }) } });
    (window as any).__uiSearches = 0;
    (window as any).__details = 0;
    class SearchRequest extends HTMLElement {
      set textQuery(value: string) {
        (window as any).__uiSearches++;
        (window as any).__canonicalSearch = value;
        const search: any = this.closest('gmp-place-search');
        search.places = [{ id: 'real-external-id', location: { lat: () => 49.49, lng: () => 20.04 } }];
        const button = document.createElement('button'); button.textContent = 'Zewnętrzna Firma Google';
        button.onclick = () => { const event: any = new Event('gmp-select'); event.place = search.places[0]; search.dispatchEvent(event); };
        search.append(button); search.dispatchEvent(new Event('gmp-load'));
      }
    }
    class DetailsRequest extends HTMLElement {
      set place(id: string) { (window as any).__details++; const text = document.createElement('p'); text.textContent = `Kontakt Google: ${id}`; this.parentElement!.append(text); }
    }
    customElements.define('gmp-place-text-search-request', SearchRequest);
    customElements.define('gmp-place-details-place-request', DetailsRequest);
    (window as any).google = { maps: { importLibrary: async () => ({}) } };
  }, { denied: Boolean(options.deniedGps) });
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname;
    let data: any = {};
    if (path === '/api/discovery/config') data = config;
    if (path === '/api/health/csrf-token') data = { csrfToken: 'test-csrf-token' };
    if (path === '/api/discovery/locations') data = { items: [town] };
    if (path === '/api/search') { native.push(url); data = options.empty ? [] : [own, { ...own, _id: '012345678901234567890124', name: 'Profil bez weryfikacji', verified: false, promo: {} }]; }
    if (path === '/api/services') data = [];
    if (path === '/api/services/categories' || path === '/api/categories') data = config.categories.map((c: any) => ({ ...c, name: c.label, slug: c.id, subcategories: (c.services || []).map((s: any) => ({ ...s, name: s.label, slug: s.id })) }));
    if (path === '/api/ai/concierge/v2') {
      ai.push(route.request().postDataJSON());
      data = { result: { reply: 'Mogę pomóc znaleźć hydraulika. Wybierz profile lub mapę.', detectedService: 'hydraulika', uiPhase: 'providers', nextStep: 'suggest_providers' }, agents: { matching: { service: 'hydraulika', topProviders: options.empty ? [] : [{ ...own, id: own._id }] } } };
    }
    if (path === '/api/discovery/marketplace') {
      const input = route.request().postDataJSON(); requests.push(input);
      if (options.failure) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Źródła zewnętrzne chwilowo niedostępne.' }) });
      data = { searchId: `search-${requests.length}`, criteria: { category: 'hydraulika', city: 'Nowy Targ', radiusKm: input.radiusKm }, braveKey: 'a'.repeat(64), braveUnchanged: Boolean(input.braveKey),
        sources: { external: { status: 'client_required', renderer: 'places_ui_kit', request: { textQuery: 'hydraulik Nowy Targ', maxResultCount: 5, locationRestriction: { south: 49.2, north: 49.8, west: 19.5, east: 20.6 } } }, brave: { status: input.braveKey ? 'disabled' : 'ok' }, partner: { status: 'disabled' } },
        businesses: input.braveKey ? [] : [{ source: 'brave', sourceId: 'web-business', name: 'Firma Zewnętrzna Brave', registrationStatus: 'not_linked', verified: false, listingType: 'web_result', matching: { score: 70, reasons: ['Usługa i miejscowość'], missing: [] }, provenance: [{ source: 'brave', url: 'https://company.example/' }] }] };
    }
    if (path === '/api/discovery/subscriptions/confirm') data = { ok: true, message: 'Adres został potwierdzony.' };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
  return { requests, native, ai };
}
async function showResults(page: Page) {
  if (!(await page.locator('[data-marketplace-results]').isVisible())) await page.getByRole('button', { name: /Wyniki \(/ }).click();
  await expect(page.getByRole('heading', { name: 'Firmy zewnętrzne', exact: true })).toBeVisible();
}
test('original landing has direct Home and existing AI, without the second discovery form', async ({ page }) => {
  const data = await prepare(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Opisz problem z AI', exact: true })).toBeVisible();
  await expect(page.getByLabel('W czym potrzebujesz pomocy?', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Najpierw zobacz mapę wykonawców', exact: true }).click();
  await expect(page).toHaveURL(/home\?view=map&source=landing_map/);
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Wszystkie filtry', exact: true })).toBeVisible();
  await page.waitForTimeout(1400); expect(data.requests).toHaveLength(0);
});
test('one Home list distinguishes profiles, verification, actual promotion, Google and Brave', async ({ page }) => {
  const data = await prepare(page);
  await page.goto('/home?view=list&service=hydraulika');
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google', exact: true })).toBeVisible();
  const profiles = page.locator('[data-provider-source="helpfli"]');
  await expect(profiles).toHaveCount(2);
  await expect(profiles.first()).toContainText('Promowany');
  await expect(profiles.first()).toContainText('Zweryfikowany przez Helpfli');
  await expect(profiles.last()).not.toContainText('Zweryfikowany przez Helpfli');
  await expect(profiles.last()).not.toContainText('Promowany');
  await expect(page.getByRole('heading', { name: 'Firma Zewnętrzna Brave', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pokaż dostępny kontakt' }).click();
  await expect(page.getByText('Kontakt ustalasz samodzielnie. Ta firma nie otrzyma zapytania przez Helpfli.')).toBeVisible();
  expect(data.requests).toHaveLength(1); expect(data.requests[0].radiusKm).toBe(20);
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(1);
  await page.screenshot({ path: test.info().outputPath('marketplace-desktop-list.png'), fullPage: true });
});
test('view switches, collapsing results, sorting and repeated details do not repeat paid searches', async ({ page }) => {
  const data = await prepare(page);
  await page.goto('/home?view=list&service=hydraulika');
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  await page.getByRole('button', { name: 'Zewnętrzna Firma Google' }).click();
  await expect(page.getByText('Kontakt Google: real-external-id')).toBeVisible();
  await page.getByRole('button', { name: 'Pokaż mapę wykonawców', exact: true }).click();
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
  await showResults(page);
  await page.getByRole('button', { name: 'Zwiń listę wykonawców' }).click();
  await showResults(page);
  await page.getByRole('button', { name: 'Pokaż listę wykonawców', exact: true }).click();
  await page.getByRole('button', { name: 'Zewnętrzna Firma Google' }).click();
  await page.getByRole('button', { name: /Domyślne/ }).click();
  await page.getByRole('button', { name: 'Ocena · od najwyższej' }).click();
  await page.waitForTimeout(1600);
  expect(data.requests).toHaveLength(1);
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(1);
  expect(await page.evaluate(() => (window as any).__details)).toBe(1);
});
test('existing filters allow a manual town after GPS denial, and do not silently substitute Warsaw', async ({ page }) => {
  const data = await prepare(page, { deniedGps: true });
  await page.goto('/home?view=list&service=hydraulika');
  await page.waitForTimeout(1300); expect(data.requests).toHaveLength(0);
  await page.getByRole('button', { name: 'Wszystkie filtry', exact: true }).click();
  await page.getByRole('textbox', { name: 'Miejscowość wyszukiwania' }).fill('Nowy Targ');
  await page.getByRole('button', { name: /Nowy Targ.*MAŁOPOLSKIE/ }).click();
  await page.getByRole('button', { name: /Zastosuj/ }).click();
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  expect(data.requests[0].center).toMatchObject(town.center);
  expect(data.native.some(url => url.searchParams.get('radius') === '20' && url.searchParams.get('lat') === String(town.center.lat))).toBe(true);
});
test('existing AI conversation opens the original Home even with zero registered providers', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  const data = await prepare(page, { empty: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Opisz problem z AI', exact: true }).click();
  const input = page.getByPlaceholder('Krótko opisz problem lub dodaj zdjęcie/film…');
  await input.fill('Szukam hydraulika w Nowym Targu'); await input.press('Enter');
  await page.getByRole('button', { name: 'Pokaż mapę i wszystkie źródła', exact: true }).click();
  await expect(page).toHaveURL(/home\?view=map&source=ai&service=hydraulika/);
  await showResults(page);
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  expect(data.ai).toHaveLength(1); expect(data.requests).toHaveLength(1);
});
test('external source failure leaves the existing Helpfli profiles usable', async ({ page }) => {
  await prepare(page, { failure: true });
  await page.goto('/home?view=list&service=hydraulika');
  await expect(page.getByText('Źródła zewnętrzne chwilowo niedostępne.', { exact: true })).toBeVisible();
  await expect(page.locator('[data-provider-source="helpfli"]')).toHaveCount(2);
});
test('panning searches once after settling, reuses Brave for the locality and keeps one map', async ({ page }) => {
  const data = await prepare(page);
  await page.goto('/home?view=map&service=hydraulika');
  await showResults(page);
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  await page.getByRole('button', { name: 'Zwiń listę wykonawców' }).click();
  const map = await page.locator('.leaflet-container').boundingBox();
  if (!map) throw new Error('Map missing');
  const x = map.x + map.width * 0.3, y = map.y + map.height * 0.55;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + 210, y + 100, { steps: 12 }); await page.mouse.up();
  await expect.poll(() => data.requests.length, { timeout: 10000 }).toBe(2);
  expect(data.requests[1].bbox).toMatch(/^[-\d.]+,[-\d.]+,[-\d.]+,[-\d.]+$/);
  expect(data.requests[1].braveKey).toBe('a'.repeat(64));
  await showResults(page);
  await expect(page.getByRole('heading', { name: 'Firma Zewnętrzna Brave', exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(2);
  await page.getByRole('button', { name: 'Zwiń listę wykonawców' }).click();
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 3, y + 3, { steps: 2 }); await page.mouse.up();
  await page.waitForTimeout(1700); expect(data.requests).toHaveLength(2);
});
test('verified-only filters omit external results without charging again, and removing them reuses the current widget', async ({ page }) => {
  const data = await prepare(page);
  await page.goto('/home?view=list&service=hydraulika');
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  await page.getByRole('button', { name: 'Verified', exact: true }).click();
  await expect(page.getByText('Te filtry dotyczą potwierdzonych danych profili Helpfli. Wyniki zewnętrzne są na razie pominięte.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeHidden();
  await expect(page.locator('[data-provider-source="helpfli"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Verified', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  expect(data.requests).toHaveLength(1); expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(1);
});
test('kill switch and legacy search links keep original Home available', async ({ page }) => {
  const data = await prepare(page, { enabled: false });
  await page.goto('/find?category=hydraulika&city=Nowy%20Targ');
  await expect(page).toHaveURL(/home\?view=map/);
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
  await page.waitForTimeout(1300); expect(data.requests).toHaveLength(0);
});
test('mobile list and the single map fit the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page);
  await page.goto('/home?view=list&service=hydraulika');
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: 'Pokaż mapę wykonawców', exact: true }).click();
  await showResults(page);
  await expect.poll(() => page.locator('.external-provider-pin').evaluateAll(elements => elements.some(element => {
    const marker = element.getBoundingClientRect(), map = element.closest('.leaflet-container')!.getBoundingClientRect();
    return marker.x >= map.x && marker.y >= map.y && marker.right <= map.right && marker.bottom <= map.bottom;
  }))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
  await page.getByRole('button', { name: 'Zwiń listę wykonawców' }).click();
  await page.getByRole('button', { name: 'Mapa na pełny ekran', exact: true }).click();
  await expect(page.locator('.leaflet-container')).toBeVisible();
  await page.getByRole('button', { name: 'Wyjdź z pełnego ekranu mapy', exact: true }).click();
  await showResults(page);
  await page.screenshot({ path: test.info().outputPath('marketplace-mobile-map.png') });
});
test('email scanners still cannot confirm via GET, and tokens are removed from the URL', async ({ page }) => {
  await prepare(page);
  let confirms = 0;
  page.on('request', r => { if (new URL(r.url()).pathname === '/api/discovery/subscriptions/confirm') confirms++; });
  await page.goto(`/find/confirm#token=${'a'.repeat(64)}.${'b'.repeat(32)}.${'c'.repeat(64)}`);
  await expect(page.getByRole('button', { name: 'Potwierdzam adres e-mail' })).toBeVisible();
  expect(new URL(page.url()).hash).toBe(''); expect(confirms).toBe(0);
  await page.getByRole('button', { name: 'Potwierdzam adres e-mail' }).click();
  await expect(page.getByRole('status')).toContainText('Adres został potwierdzony'); expect(confirms).toBe(1);
});
