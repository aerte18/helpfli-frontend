import { expect, test, Page } from '@playwright/test';
import { createRequire } from 'node:module';
const backendRequire = createRequire(new URL('../../../backend/package.json', import.meta.url));
const { publicConfig } = backendRequire('./discovery/config');
const { NEARBY_TYPES } = backendRequire('./discovery/uiKitSource');
const town = { id: 'simc:0961538', label: 'Nowy Targ', admin: 'nowotarski, MAŁOPOLSKIE', center: { lat: 49.4775, lng: 20.032 }, token: 'test-location-token' };
const own = { _id: '012345678901234567890123', name: 'Firma Helpfli Testowa', service: 'Hydraulika', allServices: ['Hydraulika'], lat: 49.48, lng: 20.03, verified: true, rating: 4.8, promo: { highlightUntil: '2099-01-01T00:00:00Z' } };
const browserErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => { const errors: string[] = []; browserErrors.set(page, errors); page.on('pageerror', error => errors.push(error.message)); });
test.afterEach(({ page }) => { expect(browserErrors.get(page)).toEqual([]); });
async function prepare(page: Page, options: { enabled?: boolean; failure?: boolean; deniedGps?: boolean; empty?: boolean; quota?: boolean; uiError?: boolean; lazyUi?: boolean } = {}) {
  const requests: any[] = [], native: URL[] = [], ai: any[] = [];
  const controls = { failure: Boolean(options.failure), quota: Boolean(options.quota), hold: false, release: undefined as undefined | (() => void) };
  const saved = { ...process.env };
  let config;
  try { Object.assign(process.env, { DISCOVERY_ENABLED: '1', DISCOVERY_EXPANDED_ENABLED: '1' }); config = { ...publicConfig(), enabled: options.enabled !== false, externalMode: 'ui_kit', locationsEnabled: true, mail: { enabled: false } }; }
  finally { process.env = saved; }
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['127.0.0.1', 'localhost'].includes(url.hostname) || url.pathname.startsWith('/api/')) return route.continue();
    return route.abort();
  });
  await page.addInitScript(({ denied, uiError, lazyUi }) => {
    localStorage.setItem('qs_consent_v2', JSON.stringify({ necessary: true, analytics: false, marketing: false, preferences: false, updatedAt: new Date().toISOString(), version: 2 }));
    sessionStorage.setItem('helpfli.founding_popup.shown_this_session', '1');
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: (ok: any, fail: any) => denied ? fail({ code: 1 }) : ok({ coords: { latitude: 49.4775, longitude: 20.032 } }) } });
    (window as any).__uiSearches = 0;
    (window as any).__details = 0;
    (window as any).__uiError = uiError;
    class SearchRequest extends HTMLElement {
      set textQuery(value: string) {
        (window as any).__uiSearches++;
        (window as any).__canonicalSearch = value;
        const search: any = this.closest('gmp-place-search');
        (window as any).__searchTemplate = search.querySelector('template')?.innerHTML;
        if ((window as any).__uiError) { search.dispatchEvent(new Event('gmp-error')); return; }
        const complete = () => {
          search.places = this.tagName === 'GMP-PLACE-NEARBY-SEARCH-REQUEST'
            ? Array.from({length:20},(_,i)=>({id:`nearby-${i}`,location:{lat:()=>49.49+i*0.0001,lng:()=>20.04+i*0.0001}}))
            : [{ id: 'real-external-id', location: { lat: () => 49.49, lng: () => 20.04 } }];
          const button = document.createElement('button'); button.textContent = 'Zewnętrzna Firma Google';
          button.onclick = () => { const event: any = new Event('gmp-select'); event.place = search.places[0]; search.dispatchEvent(event); };
          search.append(button); search.dispatchEvent(new Event('gmp-load'));
        };
        if ((window as any).__delayUi) ((window as any).__pendingUi ||= []).push(complete);
        else if (lazyUi) {
          const waitForVisible = () => {
            if (!search.isConnected) return;
            const rect = search.getBoundingClientRect();
            const scroller = search.closest('[data-marketplace-results]')?.firstElementChild?.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0 && (!scroller || rect.top < scroller.bottom && rect.bottom > scroller.top)) complete();
            else requestAnimationFrame(waitForVisible);
          };
          search.style.minHeight = '100px'; requestAnimationFrame(waitForVisible);
        } else complete();
      }
    }
    class NearbyRequest extends SearchRequest {
      set locationRestriction(value: any) {
        (window as any).__nearbyRequest = {circle:value,types:(this as any).includedTypes,maxResultCount:(this as any).maxResultCount,rankPreference:(this as any).rankPreference};
        this.textQuery='nearby-service-preview';
      }
    }
    class DetailsRequest extends HTMLElement {
      set place(id: string) { (window as any).__details++; const text = document.createElement('p'); text.textContent = `Kontakt Google: ${id}`; this.parentElement!.append(text); this.parentElement!.dispatchEvent(new Event('gmp-load')); }
    }
    customElements.define('gmp-place-text-search-request', SearchRequest);
    customElements.define('gmp-place-nearby-search-request', NearbyRequest);
    customElements.define('gmp-place-details-place-request', DetailsRequest);
    (window as any).google = { maps: { importLibrary: async () => ({}) } };
  }, { denied: Boolean(options.deniedGps), uiError: Boolean(options.uiError), lazyUi: Boolean(options.lazyUi) });
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname;
    let data: any = {};
    if (path === '/api/discovery/config') data = config;
    if (path === '/api/health/csrf-token') data = { csrfToken: 'test-csrf-token' };
    if (path === '/api/discovery/locations') data = { items: [town] };
    if (path === '/api/search') { native.push(url); data = options.empty ? [] : [own, { ...own, _id: '012345678901234567890124', name: 'Profil bez weryfikacji', verified: false, promo: {} }]; }
    if (path === '/api/services') data = [];
    if (path === `/api/user-services/provider/${own._id}`) data = [];
    if (path === `/api/users/${own._id}`) data = { ...own, role: 'provider', services: [], allServices: ['Hydraulika'], kyc: {status:'verified'} };
    if (path === `/api/providers/${own._id}/mini`) data = {badges:[]};
    if (path === `/api/social/portfolio/${own._id}`) data = {items:[]};
    if (path === '/api/services/categories' || path === '/api/categories') data = config.categories.map((c: any) => ({ ...c, name: c.label, slug: c.id, subcategories: (c.services || []).map((s: any) => ({ ...s, name: s.label, slug: s.id })) }));
    if (path === '/api/ai/concierge/v2') {
      ai.push(route.request().postDataJSON());
      data = { result: { reply: 'Mogę pomóc znaleźć hydraulika. Wybierz profile lub mapę.', detectedService: 'hydraulika', uiPhase: 'providers', nextStep: 'suggest_providers' }, agents: { matching: { service: 'hydraulika', topProviders: options.empty ? [] : [{ ...own, id: own._id }] } } };
    }
    if (path === '/api/discovery/marketplace') {
      const input = route.request().postDataJSON(); requests.push(input);
      if (controls.hold) await new Promise<void>(resolve => { controls.release = resolve; });
      if (controls.failure) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Źródła zewnętrzne chwilowo niedostępne.' }) });
      const bounds = input.bbox ? input.bbox.split(',').map(Number) : [49.4775 - input.radiusKm / 111, 20.032 - input.radiusKm / 72, 49.4775 + input.radiusKm / 111, 20.032 + input.radiusKm / 72];
      if (!(input.services||[]).length && !(input.query||'').trim()) {
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({searchId:`browse-${requests.length}`,criteria:{mode:'nearby',category:'',city:town.label,radiusKm:input.radiusKm},businesses:[],sources:{
          external:controls.quota?{status:'budget_exhausted'}:{status:'client_required',renderer:'places_ui_kit',request:{kind:'nearby',includedTypes:NEARBY_TYPES,maxResultCount:20,center:input.center||town.center,radiusKm:input.radiusKm,locationRestriction:{south:bounds[0],west:bounds[1],north:bounds[2],east:bounds[3]}}},
          brave:{status:'disabled'},partner:{status:'disabled'},
        }})});
      }
      data = { searchId: `search-${requests.length}`, criteria: { category: 'hydraulika', city: 'Nowy Targ', radiusKm: input.radiusKm }, braveKey: 'a'.repeat(64), braveUnchanged: Boolean(input.braveKey),
        sources: { external: controls.quota ? { status: 'budget_exhausted' } : { status: 'client_required', renderer: 'places_ui_kit', request: { textQuery: 'hydraulik Nowy Targ', maxResultCount: 5, locationRestriction: { south: bounds[0], west: bounds[1], north: bounds[2], east: bounds[3] } } }, brave: { status: controls.quota ? 'budget_exhausted' : input.braveKey ? 'disabled' : 'ok' }, partner: { status: 'disabled' } },
        businesses: controls.quota || input.braveKey ? [] : [{ source: 'brave', sourceId: 'web-business', name: 'Firma Zewnętrzna Brave', description: 'Syntetyczny opis ze źródła, widoczny tylko w profilu firmy.', descriptionKind: 'search_excerpt', registrationStatus: 'not_linked', verified: false, listingType: 'web_result', matching: { score: 70, reasons: ['Usługa i miejscowość'], missing: [] }, provenance: [{ source: 'brave', url: 'https://company.example/' }] }] };
    }
    if (path === '/api/discovery/subscriptions/confirm') data = { ok: true, message: 'Adres został potwierdzony.' };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
  return { requests, native, ai, controls };
}
async function showResults(page: Page) {
  if (!(await page.locator('[data-marketplace-results]').isVisible())) await page.getByRole('button', { name: /Wyniki \(/ }).click();
  await expect(page.getByRole('heading', { name: 'Firmy zewnętrzne', exact: true })).toBeVisible();
}
async function switchView(page: Page, view: 'map'|'list') {
  const tabs=page.getByRole('tablist',{name:'Widok wyszukiwania',exact:true});
  if(await tabs.isVisible())await tabs.getByRole('tab',{name:view==='map'?'Mapa':'Lista',exact:true}).click();
  else await page.getByRole('button',{name:view==='map'?'Pokaż mapę wykonawców':'Pokaż listę wykonawców',exact:true}).click();
}
async function applyMapRadius(page: Page, radius: number) {
  await page.getByRole('button', { name: 'Wszystkie filtry', exact: true }).click();
  await page.getByRole('slider', { name: 'Promień wyszukiwania w kilometrach' }).fill(String(radius));
  await page.getByRole('button', { name: 'Zastosuj', exact: true }).click();
}
test('original landing has direct Home and existing AI, without the second discovery form', async ({ page }) => {
  const data = await prepare(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Opisz problem z AI', exact: true })).toBeVisible();
  await expect(page.getByLabel('W czym potrzebujesz pomocy?', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Najpierw zobacz mapę wykonawców', exact: true }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('source')).toBe('landing_map');
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Wszystkie filtry', exact: true })).toBeVisible();
  await expect(page.locator('.external-provider-pin')).toHaveCount(20);
  expect(data.requests).toHaveLength(1); expect(data.requests[0].services).toEqual([]);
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
  await expect(page.getByText('Syntetyczny opis ze źródła, widoczny tylko w profilu firmy.')).toBeHidden();
  await page.getByRole('button', { name: 'Firma Zewnętrzna Brave', exact: true }).click();
  const profile = page.getByRole('dialog'); await expect(profile).toBeVisible();
  await expect(profile).toContainText('Syntetyczny opis ze źródła, widoczny tylko w profilu firmy.');
  await expect(profile.getByText('Opinie Google nie są opiniami Helpfli. Cenę, dostępność, zakres prac i dojazd potwierdź z firmą.')).toBeHidden();
  await expect(profile).toContainText('Ta firma nie otrzyma zapytania przez Helpfli.');
  await profile.getByRole('button', { name: 'Wróć do wyników' }).click();
  await expect(profile).toBeHidden();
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
  await expect(page.getByRole('dialog')).toContainText('Opinie Google nie są opiniami Helpfli.');
  expect(await page.evaluate(() => (window as any).__searchTemplate)).not.toContain('gmp-place-phone-number');
  await page.keyboard.press('Escape');
  await switchView(page,'map');
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
  await showResults(page);
  await page.getByRole('button', { name: 'Zwiń listę wykonawców' }).click();
  await showResults(page);
  await switchView(page,'list');
  await page.getByRole('button', { name: 'Zewnętrzna Firma Google' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Wróć do wyników' }).click();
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
  await expect.poll(() => new URL(page.url()).searchParams.get('source')).toBe('ai');
  await expect.poll(() => new URL(page.url()).searchParams.get('service')).toBe('hydraulika');
  await showResults(page);
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  expect(data.ai).toHaveLength(1); expect(data.requests).toHaveLength(1);
});
test('external source failure leaves the existing Helpfli profiles usable', async ({ page }) => {
  await prepare(page, { failure: true });
  await page.goto('/home?view=list&service=hydraulika');
  await expect(page.locator('[data-marketplace-results]').getByText('Źródła zewnętrzne chwilowo niedostępne.', { exact: true })).toBeVisible();
  await expect(page.locator('[data-provider-source="helpfli"]')).toHaveCount(2);
});

test('direct map entry reveals the native lazy widget automatically, then allows collapsing without losing pins', async ({ page }) => {
  const data = await prepare(page, { lazyUi: true });
  await page.goto('/home?view=map&service=hydraulika');
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  await expect(page.locator('[data-marketplace-results]')).toBeVisible();
  await page.getByRole('button', { name: 'Zwiń listę wykonawców', exact: true }).click();
  await expect(page.locator('[data-marketplace-results]')).toBeHidden();
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  await showResults(page);
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  expect(data.requests).toHaveLength(1);
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(1);
});

test('a slow refresh and then an API error do not erase already loaded external pins', async ({ page }) => {
  const data = await prepare(page);
  await page.goto('/home?view=map&service=hydraulika');
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  data.controls.hold = true;
  await applyMapRadius(page, 40);
  await expect(page.locator('[data-external-map-status]')).toContainText(/Odświeżam|odświeżą/);
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  await expect.poll(() => Boolean(data.controls.release), { timeout: 10000 }).toBe(true);
  data.controls.failure = true; data.controls.release!();
  await expect(page.locator('[data-external-map-status]')).toContainText('chwilowo niedostępne');
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  await showResults(page);
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  await expect(page.getByText('Nadal pokazujemy ostatnio wczytane wyniki.', { exact: false })).toBeVisible();
  expect(data.requests).toHaveLength(2);
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(1);
});

test('an exhausted source budget is explained directly on the collapsed map', async ({ page }) => {
  const data = await prepare(page, { quota: true });
  await page.goto('/home?view=map&service=hydraulika');
  await expect(page.locator('[data-external-map-status]')).toContainText('limit zapytań');
  await expect(page.locator('.external-provider-pin')).toHaveCount(0);
  expect(data.requests).toHaveLength(1);
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(0);
  await showResults(page);
  await expect(page.locator('[data-provider-source="helpfli"]')).toHaveCount(2);
});

test('Helpfli-only map filters explain disappearing pins and restore them without paid requests', async ({ page }) => {
  const data = await prepare(page);
  await page.goto('/home?view=map&service=hydraulika');
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  await page.getByRole('button', { name: 'Verified', exact: true }).click();
  await expect(page.locator('.external-provider-pin')).toHaveCount(0);
  await expect(page.locator('[data-external-map-status]')).toContainText('Te filtry dotyczą');
  await page.getByRole('button', { name: 'Verified', exact: true }).click();
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  await expect(page.locator('[data-external-map-status]')).toHaveCount(0);
  expect(data.requests).toHaveLength(1);
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(1);
});

test('late native results from an obsolete request cannot replace current map pins', async ({ page }) => {
  await prepare(page);
  await page.goto('/home?view=map&service=hydraulika');
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  await page.evaluate(() => { (window as any).__delayUi = true; });
  await applyMapRadius(page, 40);
  await expect.poll(() => page.evaluate(() => (window as any).__pendingUi?.length || 0), { timeout: 10000 }).toBe(1);
  await expect(page.locator('[data-external-map-status]')).toContainText('Pokazujemy ostatnio wczytane');
  await applyMapRadius(page, 60);
  await expect.poll(() => page.evaluate(() => (window as any).__pendingUi?.length || 0), { timeout: 10000 }).toBe(2);
  await page.evaluate(() => (window as any).__pendingUi[0]());
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  await expect(page.locator('[data-external-map-status]')).toContainText('Pokazujemy ostatnio wczytane');
  await page.evaluate(() => (window as any).__pendingUi[1]());
  await expect(page.locator('.external-provider-pin')).toHaveCount(1);
  await expect(page.locator('[data-external-map-status]')).toHaveCount(0);
});

test('retrying a native error reserves a new request before calling Google again', async ({ page }) => {
  const data = await prepare(page, { uiError: true });
  await page.goto('/home?view=map&service=hydraulika');
  await expect(page.locator('[data-external-map-status]')).toContainText('Nie udało się wczytać');
  await showResults(page);
  data.controls.hold = true;
  await page.getByRole('button', { name: 'Ponów wczytywanie Google', exact: true }).click();
  await expect.poll(() => Boolean(data.controls.release), { timeout: 10000 }).toBe(true);
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(1);
  await page.evaluate(() => { (window as any).__uiError = false; });
  data.controls.release!();
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  expect(data.requests).toHaveLength(2);
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(2);
});

test('retrying a native error cannot bypass an exhausted backend budget', async ({ page }) => {
  const data = await prepare(page, { uiError: true });
  await page.goto('/home?view=map&service=hydraulika');
  await expect(page.locator('[data-external-map-status]')).toContainText('Nie udało się wczytać');
  await showResults(page);
  data.controls.quota = true;
  await page.getByRole('button', { name: 'Ponów wczytywanie Google', exact: true }).click();
  await expect(page.locator('[data-external-map-status]')).toContainText('limit zapytań');
  expect(data.requests).toHaveLength(2);
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(1);
});
test('panning and zooming wait for confirmation; one click refreshes and reuses Brave', async ({ page }) => {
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
  const apply = page.getByRole('button', { name: 'Wyszukaj w wyznaczonym obszarze', exact: true });
  await expect(apply).toBeVisible();
  await page.waitForTimeout(5500); expect(data.requests).toHaveLength(1);
  const nativeBefore = data.native.length;
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await page.waitForTimeout(1200); expect(data.requests).toHaveLength(1); expect(data.native.length).toBe(nativeBefore);
  await apply.click();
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
test('distance slider does not fetch until the confirmation button, also inside filters', async ({ page }) => {
  const data = await prepare(page);
  await page.goto('/home?view=list&service=hydraulika');
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  const before = data.native.length;
  await expect(page.getByRole('slider', { name: 'Promień wyszukiwania w kilometrach' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Wszystkie filtry', exact: true }).click();
  await page.getByRole('slider', { name: 'Promień wyszukiwania w kilometrach' }).fill('40');
  await page.waitForTimeout(5500); expect(data.requests).toHaveLength(1); expect(data.native.length).toBe(before);
  await page.getByRole('button', { name: 'Zamknij filtry', exact: true }).click();
  await page.getByRole('button', { name: 'Wyszukaj w promieniu 40 km', exact: true }).click();
  await expect.poll(() => data.requests.length).toBe(2); expect(data.requests[1].radiusKm).toBe(40);
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  await page.getByRole('button', { name: 'Wszystkie filtry', exact: true }).click();
  await page.getByRole('slider', { name: 'Promień wyszukiwania w kilometrach' }).last().fill('60');
  await page.waitForTimeout(1200); expect(data.requests).toHaveLength(2);
  await page.getByRole('button', { name: 'Zastosuj', exact: true }).click();
  await expect.poll(() => data.requests.length, { timeout: 10000 }).toBe(3); expect(data.requests[2].radiusKm).toBe(60);
});
test('verified-only filters omit external results without charging again, and removing them reuses the current widget', async ({ page }) => {
  const data = await prepare(page);
  await page.goto('/home?view=list&service=hydraulika');
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  await page.getByRole('button', { name: 'Verified', exact: true }).click();
  await expect(page.locator('[data-marketplace-results]').getByText('Te filtry dotyczą potwierdzonych danych profili Helpfli. Wyniki zewnętrzne są na razie pominięte.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeHidden();
  await expect(page.locator('[data-provider-source="helpfli"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Verified', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  expect(data.requests).toHaveLength(1); expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(1);
});
test('kill switch and legacy search links keep original Home available', async ({ page }) => {
  const data = await prepare(page, { enabled: false });
  await page.goto('/find?category=hydraulika&city=Nowy%20Targ');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/home');
  await expect.poll(() => new URL(page.url()).searchParams.get('view')).toBe('map');
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
  await page.waitForTimeout(1300); expect(data.requests).toHaveLength(0);
});
test('mobile list and the single map fit the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page);
  await page.goto('/home?view=list&service=hydraulika');
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await switchView(page,'map');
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
test('external profiles fit mobile, keep contact in details and return focus to the result', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const data = await prepare(page);
  await page.goto('/home?view=list&service=hydraulika');
  const business = page.getByRole('button', { name: 'Firma Zewnętrzna Brave', exact: true });
  await expect(business).toBeVisible(); await business.click();
  const dialog = page.getByRole('dialog'); await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Opis', exact: true })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Otwórz stronę ze źródła' })).toHaveAttribute('href', 'https://company.example/');
  expect(await dialog.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: test.info().outputPath('external-provider-mobile-profile.png') });
  await page.keyboard.press('Escape'); await expect(dialog).toBeHidden(); await expect(business).toBeFocused();
  expect(data.requests).toHaveLength(1); expect(await page.evaluate(() => (window as any).__details)).toBe(0);
});
test('mobile map confirmation stays above the guest bar and does not search by itself', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const data = await prepare(page);
  await page.goto('/home?view=map&service=hydraulika');
  await showResults(page);
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Google' })).toBeVisible();
  await page.getByRole('button', { name: 'Zwiń listę wykonawców' }).click();
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  const apply = page.getByRole('button', { name: 'Wyszukaj w wyznaczonym obszarze', exact: true });
  await expect(apply).toBeVisible();
  const rect = await apply.boundingBox(); expect(rect!.y + rect!.height).toBeLessThan(750);
  await expect(page.getByTestId('ai-fab')).toBeHidden();
  await page.waitForTimeout(1400); expect(data.requests).toHaveLength(1);
  await page.screenshot({ path: test.info().outputPath('manual-area-mobile-confirmation.png') });
  await apply.click(); await expect.poll(() => data.requests.length, { timeout: 10000 }).toBe(2);
});

test('mobile guest can continue an order without a login bar covering the submit button', async ({ page }) => {
  await page.setViewportSize({width:390,height:844}); await prepare(page);
  await page.goto('/create-order');
  await page.getByRole('button',{name:'Rodzaj pomocy — wybierz kategorię i usługę',exact:true}).click();
  await page.getByRole('textbox',{name:'Szukaj usługi w katalogu',exact:true}).fill('wycieku');
  await page.getByRole('button',{name:'Hydraulika',exact:true}).click();await page.getByRole('button',{name:'Naprawa wycieku',exact:true}).click();
  await page.getByRole('textbox',{name:'Opisz, w czym potrzebujesz pomocy',exact:true}).fill('Potrzebuję naprawy cieknącego kranu w kuchni.');
  await page.locator('#order-location').fill('Nowy Targ');
  await expect(page.locator('[data-qs-guest-mobile-cta]')).toHaveCount(0);
  await page.screenshot({path:test.info().outputPath('guest-order-submit-visible.png')});
  await page.getByRole('button',{name:'Kontynuuj — potwierdź konto',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Potwierdź dane i wyślij zlecenie',exact:true})).toBeVisible();
  const draft=await page.evaluate(()=>JSON.parse(localStorage.getItem('helpfli_order_draft_v1')!).draft);
  expect(draft.description).toContain('cieknącego');expect(draft.location).toBe('Nowy Targ');
  await expect(page.getByText('Hasła są identyczne',{exact:true})).toHaveCount(0);
  await expect(page.getByTestId('ai-fab')).toBeHidden();
  await page.screenshot({path:test.info().outputPath('guest-order-continue-mobile.png')});
});

test('guest quote saves text and returns to the same provider without an anonymous write', async ({page}) => {
  await prepare(page);let writes=0;
  page.on('request',r=>{if(new URL(r.url()).pathname==='/api/orders/quote-draft')writes++;});
  await page.goto(`/provider/${own._id}`);
  await page.getByRole('button',{name:'Zapytaj o wycenę',exact:true}).click();
  await page.getByPlaceholder('Np. cieknący kran w łazience, potrzebny dojazd jutro…').fill('Potrzebuję naprawy kranu jutro w kuchni.');
  await page.locator('#quote-budget').fill('200'); await page.locator('#quote-time').fill('Jutro rano');
  await page.getByRole('button',{name:'Kontynuuj — potwierdź konto',exact:true}).click();
  await expect(page).toHaveURL(/register\?next=/);
  const next=new URL(page.url()).searchParams.get('next')!;expect(next).toBe(`/provider/${own._id}?quote=1`);expect(writes).toBe(0);
  await page.goto(next);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByPlaceholder('Np. cieknący kran w łazience, potrzebny dojazd jutro…')).toHaveValue('Potrzebuję naprawy kranu jutro w kuchni.');
  await expect(page.locator('#quote-budget')).toHaveValue('200');await expect(page.locator('#quote-time')).toHaveValue('Jutro rano');
});

test('applied city radius filters and list view survive a refresh', async ({page}) => {
  const data=await prepare(page,{deniedGps:true,empty:true});await page.goto('/home?view=list&service=hydraulika');
  await page.getByRole('button',{name:'Wszystkie filtry',exact:true}).click();
  await page.getByRole('textbox',{name:'Miejscowość wyszukiwania',exact:true}).fill('Nowy Targ');
  await page.getByRole('button',{name:/Nowy Targ.*MAŁOPOLSKIE/}).click();
  await page.getByRole('dialog',{name:'Filtry wyszukiwania',exact:true}).getByRole('slider',{name:'Promień wyszukiwania w kilometrach',exact:true}).fill('40');
  await page.getByRole('button',{name:'Zastosuj',exact:true}).click();
  await expect(page.getByRole('button',{name:'Zewnętrzna Firma Google',exact:true})).toBeVisible();
  await expect.poll(()=>new URL(page.url()).searchParams.get('city')).toBe('Nowy Targ');
  await page.reload();
  await expect(page.getByRole('button',{name:'Zewnętrzna Firma Google',exact:true})).toBeVisible();
  expect(new URL(page.url()).searchParams.get('view')).toBe('list');expect(data.requests.at(-1).radiusKm).toBe(40);
  await page.getByRole('button',{name:'Wszystkie filtry',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Miejscowość wyszukiwania',exact:true})).toHaveValue('Nowy Targ');
  await page.getByRole('button',{name:'Zamknij filtry',exact:true}).click();
  const order=page.getByRole('link',{name:'Opisz zadanie bezpłatnie',exact:true});
  await expect(order).toHaveAttribute('href',/location=Nowy\+Targ/);
});

test('AI order at a provider card selects that provider instead of the previous draft', async ({page,context}) => {
  await context.grantPermissions(['geolocation']);await prepare(page);
  await page.goto('/');await page.getByRole('button',{name:'Opisz problem z AI',exact:true}).click();
  const input=page.getByPlaceholder('Krótko opisz problem lub dodaj zdjęcie/film…');await input.fill('Szukam hydraulika w Nowym Targu');await input.press('Enter');
  await page.getByRole('button',{name:'Zlecenie',exact:true}).first().click();
  await expect(page.getByText(`Wybrany wykonawca: ${own.name}`,{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>history.state.usr.preFilled.providerId)).toBe(own._id);
  expect(await page.evaluate(()=>history.state.usr.direct)).toBe(true);
});

test('directories stay outside provider cards and provider counts', async ({page}) => {
  await prepare(page);
  await page.route('**/api/discovery/marketplace',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({searchId:'resource-search',criteria:{category:'hydraulika',radiusKm:20},sources:{brave:{status:'ok'}},businesses:[{sourceId:'directory',name:'Katalog 22 firm',listingType:'directory',website:'https://directory.example/'}]})}));
  await page.goto('/home?view=list&service=hydraulika');
  await page.getByText('Inne strony z wynikami (1)',{exact:true}).click();
  await expect(page.getByRole('link',{name:'Katalog 22 firm',exact:true})).toBeVisible();
  await expect(page.locator('article[data-provider-source="external"]')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Katalog 22 firm',exact:true})).toHaveCount(0);
});

test('mobile landing keeps the three entry actions on screen without floating overlays',async({page})=>{
 await page.setViewportSize({width:390,height:844});await prepare(page);await page.goto('/');
 await expect(page.getByRole('button',{name:'Rozwiąż z AI',exact:true})).toBeInViewport();
 await expect(page.getByRole('button',{name:'Znajdź na mapie wykonawców',exact:true})).toBeInViewport();
 await expect(page.locator('[data-qs-guest-mobile-cta]')).toHaveCount(0);
 await expect(page.getByTestId('ai-fab')).toBeHidden();
 await page.screenshot({path:test.info().outputPath('landing-mobile-actions.png')});
});

for (const viewport of [{width:320,height:640},{width:390,height:844},{width:767,height:1024}]) {
 test(`simple landing keeps three aligned action cards at ${viewport.width}px`,async({page})=>{
  await page.setViewportSize(viewport);const data=await prepare(page);await page.goto('/');
  const cards=page.getByTestId('landing-actions').getByRole('button');await expect(cards).toHaveCount(3);
  for(const card of await cards.all())await expect(card).toBeInViewport();
  const boxes=await cards.evaluateAll(elements=>elements.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,width:r.width};}));
  expect(Math.max(...boxes.map(b=>b.y))-Math.min(...boxes.map(b=>b.y))).toBeLessThan(1);
  expect(boxes.every(b=>b.width>=80&&b.right<=viewport.width)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  const toggle=await page.getByRole('group',{name:'Dla kogo szukasz?'}).boundingBox();
  expect(Math.abs(toggle!.x+toggle!.width/2-viewport.width/2)).toBeLessThan(2);
  await expect(page.getByTestId('landing-popular-services').getByRole('button')).toHaveCount(6);
  await expect(page.getByTestId('landing-popular-services').getByRole('button',{name:'Hydraulik',exact:true}).locator('svg.lucide-wrench')).toHaveCount(1);
  await expect(page.getByTestId('landing-seasonal-services').getByRole('link')).toHaveCount(3);
  await expect(page.getByRole('heading',{name:'Dlaczego Helpfli?',exact:true})).toHaveCount(0);
  await expect(page.locator('details#faq')).not.toHaveAttribute('open','');
  expect(data.requests).toHaveLength(0);expect(data.ai).toHaveLength(0);
  await page.screenshot({path:test.info().outputPath(`simple-landing-${viewport.width}.png`),fullPage:true});
 });
}

test('audience switch changes actual actions and information without making searches',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const data=await prepare(page);await page.goto('/');
 await page.getByRole('button',{name:'Jestem wykonawcą',exact:true}).click();
 await expect(page.getByRole('button',{name:'Jestem wykonawcą',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('heading',{level:1})).toContainText('Pozyskuj zlecenia');
 await expect(page.getByRole('button',{name:'Przejdź do zleceń',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Zapytaj Asystenta AI',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Uzupełnij profil wykonawcy',exact:true})).toBeVisible();
 await expect(page.getByTestId('landing-popular-services')).toHaveCount(0);
 await page.locator('#faq > summary').click();
 await page.getByText('Czy AI wysyła oferty za mnie?',{exact:true}).click();
 await expect(page.getByText('Asystent pomaga przygotować treść i wycenę.',{exact:false})).toBeVisible();
 await page.getByRole('button',{name:'Szukam pomocy',exact:true}).click();
 await expect(page.getByRole('button',{name:'Dodaj zlecenie bezpłatnie',exact:true})).toBeVisible();
 await expect(page.getByTestId('landing-popular-services')).toBeVisible();
 expect(data.requests).toHaveLength(0);expect(data.ai).toHaveLength(0);
});

for(const [button,next] of [['Przejdź do zleceń','/provider-home'],['Zapytaj Asystenta AI','/provider-home'],['Uzupełnij profil wykonawcy','/account?tab=profile']]) {
 test(`guest provider action ${button} has a working registration destination`,async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const data=await prepare(page);await page.goto('/');
  await page.getByRole('button',{name:'Jestem wykonawcą',exact:true}).click();
  await page.getByRole('button',{name:button,exact:true}).click();
  await expect.poll(()=>new URL(page.url()).pathname).toBe('/register');
  expect(new URL(page.url()).searchParams.get('role')).toBe('provider');
  expect(new URL(page.url()).searchParams.get('next')).toBe(next);
  expect(data.ai).toHaveLength(0);
 });
}

test('compact information and footer retain help, legal and consent controls',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await prepare(page);await page.goto('/');
 await page.locator('#jak-to-dziala > summary').click();
 await expect(page.getByText('Potwierdź z wykonawcą zakres, termin i cenę.',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Zobacz pełną instrukcję',exact:true}).click();
 await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');
 await page.locator('#faq > summary').click();
 await page.getByText('Czy dodanie zlecenia jest bezpłatne?',{exact:true}).click();
 await expect(page.getByText('Tak. Dodanie zlecenia i porównanie otrzymanych ofert',{exact:false})).toBeVisible();
 const footer=page.getByRole('contentinfo',{name:'Linki i kontakt Helpfli'});
 for(const [name,path] of [['Pomoc i kontakt','/contact'],['Prywatność','/prywatnosc'],['Regulamin','/regulamin'],['Bezpieczeństwo płatności','/help'],['Dane operatora','/dane-firmy'],['Cennik i opłaty','/cennik']])await expect(footer.getByRole('link',{name,exact:true})).toHaveAttribute('href',path);
 await expect(footer.getByRole('button',{name:'Ustawienia prywatności',exact:true})).toBeVisible();
 const schema=await page.locator('script[type="application/ld+json"]').evaluateAll(nodes=>nodes.map(n=>JSON.parse(n.textContent||'{}')).find(s=>s['@graph']?.some(n=>n['@type']==='FAQPage')));
 expect(schema['@graph'].find(n=>n['@type']==='FAQPage').mainEntity).toHaveLength(4);
});

test('compact popular and seasonal shortcuts open the original map with their service',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await prepare(page);await page.goto('/');
 await page.getByTestId('landing-popular-services').getByRole('button',{name:'Hydraulik',exact:true}).click();
 await expect.poll(()=>new URL(page.url()).pathname).toBe('/home');
 expect(new URL(page.url()).searchParams.get('service')).toBe('hydraulika');
 expect(new URL(page.url()).searchParams.get('view')).toBe('map');
 await page.goto('/');
 const seasonal=page.getByTestId('landing-seasonal-services').getByRole('link').first();
 const destination=await seasonal.getAttribute('href');await seasonal.click();
 await expect.poll(()=>new URL(page.url()).pathname).toBe('/home');
 expect(new URL(page.url()).searchParams.get('service')).toBe(new URL(destination!,'http://local').searchParams.get('service'));
});

test('signed-in provider opens existing AI from a card without an extra floating launcher',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await prepare(page);
 const provider={...own,role:'provider',onboardingCompleted:true};
 await page.addInitScript(user=>{localStorage.setItem('token','synthetic-test-token');localStorage.setItem('user',JSON.stringify(user));},provider);
 await page.route('**/api/auth/me',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(provider)}));
 await page.goto('/');
 await expect(page.getByRole('heading',{level:1})).toContainText('Pozyskuj zlecenia');
 await expect(page.getByTestId('provider-ai-fab')).toBeHidden();
 await page.getByRole('button',{name:'Zapytaj Asystenta AI',exact:true}).click();
 await expect(page.getByPlaceholder('Zadaj pytanie...', {exact:true})).toBeVisible();
 await expect(page.getByPlaceholder('Zadaj pytanie...', {exact:true})).toHaveValue('Pomóż mi przygotować lepszą ofertę.');
});

test('simple landing retains a saved order and supports keyboard navigation',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const data=await prepare(page);
 await page.addInitScript(()=>localStorage.setItem('helpfli_order_draft_v1',JSON.stringify({version:1,savedAt:Date.now(),expiresAt:Date.now()+60000,draft:{description:'Naprawa cieknącego kranu',location:'Nowy Targ'}})));
 await page.goto('/');
 const saved=page.getByRole('complementary',{name:'Zapisane zlecenie'});
 await expect(saved).toBeVisible();
 const provider=page.getByRole('button',{name:'Jestem wykonawcą',exact:true});
 await provider.focus();await page.keyboard.press('Enter');
 await expect(provider).toHaveAttribute('aria-pressed','true');await expect(saved).toHaveCount(0);
 await page.getByRole('button',{name:'Szukam pomocy',exact:true}).focus();await page.keyboard.press('Space');
 await expect(saved).toBeVisible();
 const faq=page.locator('#faq > summary');await faq.focus();await page.keyboard.press('Enter');
 await expect(page.locator('#faq')).toHaveAttribute('open','');
 await saved.getByRole('link',{name:'Dokończ zlecenie',exact:true}).click();
 await expect.poll(()=>new URL(page.url()).searchParams.get('resume')).toBe('1');
 await expect(page.getByPlaceholder('Napisz, jaka pomoc jest potrzebna...')).toHaveValue('Naprawa cieknącego kranu');
 expect(data.requests).toHaveLength(0);expect(data.ai).toHaveLength(0);
});

for (const width of [390,1365]) {
 test(`nearby preview shows real external pins without choosing a category at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});const data=await prepare(page,{lazyUi:true,empty:width===390});
  await page.goto('/home?view=map');
  await expect(page.locator('.external-provider-pin')).toHaveCount(20);
  await expect(page.locator('[data-provider-source="helpfli"]')).toHaveCount(width===390?0:2);
  await expect(page.getByText('Firmy w okolicy — do 20 wyników Google',{exact:false})).toBeVisible();
  expect(data.requests).toHaveLength(1);expect(data.requests[0].services).toEqual([]);
  const nearby=await page.evaluate(()=>(window as any).__nearbyRequest);
  expect(nearby.circle).toEqual({center:town.center,radius:20000});
  expect(nearby.types).toContain('plumber');expect(nearby.types).toContain('electrician');
  expect(nearby.rankPreference).toBe('DISTANCE');expect(nearby.maxResultCount).toBe(20);
  await page.getByRole('button',{name:'Zwiń listę wykonawców',exact:true}).click();
  await expect(page.locator('.external-provider-pin')).toHaveCount(20);
  await switchView(page,'list');
  await expect(page.getByRole('button',{name:'Zewnętrzna Firma Google',exact:true})).toBeVisible();
  await switchView(page,'map');
  await page.waitForTimeout(1400);
  expect(data.requests).toHaveLength(1);expect(await page.evaluate(()=>(window as any).__uiSearches)).toBe(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:test.info().outputPath(`nearby-preview-${width}.png`)});
 });
}

test('category selection replaces the nearby sample with a precise search and enables web results',async({page})=>{
 const data=await prepare(page);await page.goto('/home?view=list');
 await expect(page.getByText('Firmy w okolicy — do 20 wyników Google',{exact:false})).toBeVisible();
 await page.getByRole('button',{name:'Wybierz kategorię i usługę',exact:true}).click();
 await page.getByRole('textbox',{name:'Szukaj usługi w katalogu',exact:true}).fill('wycieku');
 await page.getByRole('button',{name:'Hydraulika',exact:true}).click();
 await page.getByRole('button',{name:'Naprawa wycieku',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Firma Zewnętrzna Brave',exact:true})).toBeVisible();
 await expect(page.locator('gmp-place-text-search-request')).toHaveCount(1);
 await expect(page.locator('gmp-place-nearby-search-request')).toHaveCount(0);
 expect(data.requests).toHaveLength(2);expect(data.requests[1].services).toEqual(['hydraulika-naprawa-wycieku']);
 expect(data.requests[1].braveKey).toBeUndefined();
 expect(await page.evaluate(()=>(window as any).__uiSearches)).toBe(2);
});

test('nearby preview waits for a manual town when GPS is denied and never searches a default city',async({page})=>{
 const data=await prepare(page,{deniedGps:true});await page.goto('/home?view=list');
 await page.waitForTimeout(1300);expect(data.requests).toHaveLength(0);
 await page.getByRole('button',{name:'Wszystkie filtry',exact:true}).click();
 await page.getByRole('textbox',{name:'Miejscowość wyszukiwania',exact:true}).fill('Nowy Targ');
 await page.getByRole('button',{name:/Nowy Targ.*MAŁOPOLSKIE/}).click();
 await page.getByRole('button',{name:'Zastosuj',exact:true}).click();
 await expect(page.getByRole('button',{name:'Zewnętrzna Firma Google',exact:true})).toBeVisible();
 expect(data.requests).toHaveLength(1);expect(data.requests[0].services).toEqual([]);
 expect(data.requests[0].center).toEqual(town.center);
});

test('nearby preview keeps confirmation, reuse and source failure behavior',async({page})=>{
 const data=await prepare(page);await page.goto('/home?view=map');
 await expect(page.locator('.external-provider-pin')).toHaveCount(20);
 await page.getByRole('button',{name:'Zwiń listę wykonawców',exact:true}).click();
 await page.locator('.leaflet-control-zoom-out').click();
 const apply=page.getByRole('button',{name:'Wyszukaj w wyznaczonym obszarze',exact:true});
 await expect(apply).toBeVisible();await page.waitForTimeout(1300);expect(data.requests).toHaveLength(1);
 await apply.click();await expect.poll(()=>data.requests.length,{timeout:10000}).toBe(2);
 await expect(page.locator('.external-provider-pin')).toHaveCount(20);
 data.controls.failure=true;
 await page.getByRole('button',{name:'Wszystkie filtry',exact:true}).click();
 await page.getByRole('slider',{name:'Promień wyszukiwania w kilometrach'}).fill('30');
 await page.waitForTimeout(1300);expect(data.requests).toHaveLength(2);
 await page.getByRole('button',{name:'Zastosuj',exact:true}).click();
 await expect(page.locator('[data-external-map-status]')).toContainText('Źródła zewnętrzne chwilowo niedostępne');
 await expect(page.locator('.external-provider-pin')).toHaveCount(20);
 expect(data.requests).toHaveLength(3);expect(await page.evaluate(()=>(window as any).__uiSearches)).toBe(2);
});

test('nearby budget exhaustion explains missing external pins without hiding Helpfli profiles',async({page})=>{
 const data=await prepare(page,{quota:true});await page.goto('/home?view=map');
 await expect(page.locator('[data-external-map-status]')).toContainText('limit zapytań');
 await expect(page.locator('.external-provider-pin')).toHaveCount(0);
 await showResults(page);await expect(page.locator('[data-provider-source="helpfli"]')).toHaveCount(2);
 expect(data.requests).toHaveLength(1);expect(await page.evaluate(()=>(window as any).__uiSearches)).toBe(0);
});

for(const width of [320,390]) {
 test(`minimal Home keeps location in filters and one view switch at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:844});const data=await prepare(page);await page.goto('/home?view=list');
  await expect(page.getByRole('button',{name:'Zewnętrzna Firma Google',exact:true})).toBeVisible();
  const toolbar=page.locator('[data-qs-home-mobile-toolbar]:visible');
  expect((await toolbar.boundingBox())!.height).toBeLessThanOrEqual(76);
  await expect(page.getByRole('button',{name:'Ustaw miejscowość wyszukiwania',exact:true})).toHaveCount(0);
  await expect(page.getByText('Twoja lokalizacja (GPS)',{exact:true})).toHaveCount(0);
  await expect(page.getByText('Profile Helpfli są wyróżnione.',{exact:false})).toHaveCount(0);
  await expect(page.getByRole('toolbar',{name:'Przełącz widok',exact:true})).toHaveCount(0);
  await expect(page.getByRole('slider',{name:'Promień wyszukiwania w kilometrach',exact:true})).toHaveCount(0);
  await expect(page.getByTestId('ai-fab')).toHaveAttribute('aria-label','Zapytaj AI');
  await page.screenshot({path:test.info().outputPath(`minimal-home-list-${width}.png`)});
  await page.getByRole('button',{name:'Wszystkie filtry',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Miejscowość wyszukiwania',exact:true})).toBeVisible();
  await expect(page.getByRole('slider',{name:'Promień wyszukiwania w kilometrach',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Zamknij filtry',exact:true}).click();
  await switchView(page,'map');await showResults(page);
  await page.getByRole('button',{name:'Zwiń listę wykonawców',exact:true}).click();
  await page.getByRole('button',{name:'Zoom out',exact:true}).click();
  const apply=page.getByRole('button',{name:'Wyszukaj w wyznaczonym obszarze',exact:true});
  await expect(apply).toBeVisible();
  const box=(await apply.boundingBox())!,map=(await page.locator('[data-marketplace-map]').boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);expect(box.height).toBeLessThanOrEqual(48);
  expect(box.width).toBeLessThan(230);expect(box.y).toBeGreaterThanOrEqual(map.y);expect(box.y).toBeLessThan(map.y+32);
  expect((await page.locator('[data-map-area-action]').boundingBox())!.height).toBeLessThanOrEqual(48);
  await expect(page.locator('[data-external-map-status]')).toHaveCount(0);
  await expect(page.getByRole('button',{name:/Wyniki \(/})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:test.info().outputPath(`minimal-home-map-${width}.png`)});
  if(width===390) {
    await page.getByRole('button',{name:'Mapa na pełny ekran',exact:true}).click();
    await expect(apply).toBeVisible();
    await expect(page.getByRole('tablist',{name:'Widok wyszukiwania',exact:true})).toBeHidden();
    expect((await apply.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    await page.getByRole('button',{name:'Wyjdź z pełnego ekranu mapy',exact:true}).click();
    await expect(page.getByRole('tablist',{name:'Widok wyszukiwania',exact:true})).toBeVisible();
  }
  await page.waitForTimeout(1400);expect(data.requests).toHaveLength(1);
  await apply.focus();await page.keyboard.press('Enter');
  await expect.poll(()=>data.requests.length,{timeout:10000}).toBe(2);
 });
}

test('minimal split map keeps the area pill below its view controls',async({page})=>{
 await prepare(page);await page.setViewportSize({width:1365,height:900});await page.goto('/home?view=split&service=hydraulika');
 await expect(page.getByRole('button',{name:'Zewnętrzna Firma Google',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Zoom out',exact:true}).click();
 const apply=page.getByRole('button',{name:'Wyszukaj w wyznaczonym obszarze',exact:true});await expect(apply).toBeVisible();
 const rect=(await apply.boundingBox())!,controls=(await page.locator('[data-marketplace-map]').getByRole('toolbar',{name:'Przełącz widok',exact:true}).boundingBox())!;
 expect(rect.y).toBeGreaterThanOrEqual(controls.y+controls.height);
 expect(rect.height).toBeLessThanOrEqual(48);expect(rect.width).toBeLessThan(260);
 await page.screenshot({path:test.info().outputPath('minimal-home-split-desktop.png')});
});

for(const width of [768,1024,1440]) {
 test(`desktop landing restores the original composition at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:1000});const data=await prepare(page);await page.goto('/');
  const desktop=page.getByTestId('desktop-landing');await expect(desktop).toBeVisible();
  await expect(page.getByTestId('simple-landing')).toHaveCount(0);
  await expect(page.getByTestId('landing-actions')).toHaveCount(0);
  await expect(desktop.getByRole('heading',{level:1})).toContainText('Znajdź lokalnego fachowca');
  await expect(desktop.getByRole('heading',{name:'Dlaczego Helpfli?',exact:true})).toBeVisible();
  await expect(desktop.getByRole('button',{name:'Opisz problem z AI',exact:true})).toBeVisible();
  await expect(desktop.getByRole('button',{name:'Najpierw zobacz mapę wykonawców',exact:true})).toBeVisible();
  await expect(desktop.getByRole('button',{name:'Następny baner',exact:true})).toBeVisible();
  await expect(page.getByTestId('landing-popular-services')).toHaveCount(0);
  await expect(page.getByTestId('landing-seasonal-services')).toHaveCount(0);
  if(width>=1024)await expect(desktop.getByRole('img',{name:'Znajdź pomoc w swojej okolicy — mapa usług Helpfli',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  expect(data.requests).toHaveLength(0);expect(data.ai).toHaveLength(0);
  await page.screenshot({path:test.info().outputPath(`landing-desktop-restored-${width}.png`),fullPage:true});
 });
}

test('mobile loads only its layout; resizing preserves audience and the open AI draft',async({page})=>{
 await page.setViewportSize({width:390,height:844});const data=await prepare(page);
 const desktopChunks:string[]=[];page.on('request',r=>{if(/\/LandingStartDesktop-[^/]+\.js$/.test(new URL(r.url()).pathname))desktopChunks.push(r.url());});
 await page.goto('/');await expect(page.getByTestId('simple-landing')).toBeVisible();
 expect(desktopChunks).toHaveLength(0);
 await page.getByRole('button',{name:'Jestem wykonawcą',exact:true}).click();
 await page.setViewportSize({width:1440,height:1000});await expect(page.getByTestId('desktop-landing')).toBeVisible();
 await expect(page.getByRole('heading',{level:1})).toContainText('Pozyskuj zlecenia');
 await expect(page.getByRole('button',{name:'Jestem wykonawcą',exact:true})).toHaveAttribute('aria-pressed','true');
 expect(desktopChunks).toHaveLength(1);
 await page.setViewportSize({width:390,height:844});await expect(page.getByTestId('simple-landing')).toBeVisible();
 await expect(page.getByRole('button',{name:'Jestem wykonawcą',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'Szukam pomocy',exact:true}).click();
 await page.getByRole('button',{name:'Rozwiąż z AI',exact:true}).click();
 const input=page.getByPlaceholder('Krótko opisz problem lub dodaj zdjęcie/film…');await input.fill('Szukam pomocy przy kranie');
 await page.setViewportSize({width:1440,height:1000});await expect(page.getByTestId('desktop-landing')).toBeVisible();
 await expect(input).toHaveValue('Szukam pomocy przy kranie');
 expect(data.ai).toHaveLength(0);expect(data.requests).toHaveLength(0);expect(desktopChunks).toHaveLength(1);
});

test('restored desktop keeps working order and guest provider registration destinations',async({page})=>{
 await prepare(page);await page.setViewportSize({width:1440,height:1000});await page.goto('/');
 await page.getByRole('button',{name:'Dodaj zlecenie bezpłatnie',exact:true}).click();
 await expect.poll(()=>new URL(page.url()).pathname).toBe('/create-order');
 expect(new URL(page.url()).searchParams.get('source')).toBe('landing_hero');
 await page.goto('/');await page.getByRole('button',{name:'Jestem wykonawcą',exact:true}).click();
 await page.getByRole('button',{name:'Zapytaj Asystenta AI',exact:true}).click();
 await expect.poll(()=>new URL(page.url()).pathname).toBe('/register');
 expect(new URL(page.url()).searchParams.get('role')).toBe('provider');
 expect(new URL(page.url()).searchParams.get('next')).toBe('/provider-home');
});
