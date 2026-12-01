import { expect, test, Page } from '@playwright/test';
import { createRequire } from 'node:module';
const backendRequire = createRequire(new URL('../../../backend/package.json', import.meta.url));
const { assist: realAssist } = backendRequire('./discovery/assistant');
const { publicConfig: realPublicConfig, parseSearch: realParseSearch } = backendRequire('./discovery/config');
const { signLocation } = backendRequire('./discovery/locations');
const town = { id: 'simc:0961538', label: 'Nowy Targ', admin: 'Nowy Targ, nowotarski, MAŁOPOLSKIE', searchLabel: 'Nowy Targ, MAŁOPOLSKIE', center: { lat: 49.4775, lng: 20.032 }, source: 'gus' };

const config = {
  enabled: true, externalEnabled: true,
  cities: [{ id: 'warszawa', label: 'Warszawa' }],
  categories: [{ id: 'hydraulika', label: 'Hydraulika' }, { id: 'elektryka', label: 'Elektryka' }, { id: 'agd', label: 'Naprawa AGD' }],
  mail: { enabled: true, consentVersion: 'discovery-email-v1', consentText: 'Chcę otrzymywać od Helpfli e-maile zachęcające do założenia konta.' },
};
const internal = { source: 'helpfli', sourceId: '012345678901234567890123', providerId: '012345678901234567890123', name: 'Firma Hydrauliczna', profileUrl: '/provider/012345678901234567890123', rating: null, ratingCount: 0, reasons: ['Usługa w profilu wykonawcy', 'Warszawa wskazana w profilu'] };
const external = { source: 'google_places', sourceId: 'google-id', name: 'Firma Zewnętrzna', address: 'Warszawa', sourceUrl: 'https://www.google.com/maps/place/test', attributions: [] };
const result = { searchId: 'test-search', status: 'ready', resultCount: 2, criteria: { category: 'hydraulika', categoryLabel: 'Hydraulika', city: 'Warszawa' }, sources: { helpfli: { status: 'ok', results: [internal] }, external: { status: 'ok', results: [external] } } };
async function prepare(page: Page, options: { enabled?: boolean; failure?: boolean; uiKit?: boolean; mail?: boolean; expanded?: boolean; web?: boolean; nationwide?: boolean; locationsFailure?: boolean } = {}) {
  // This suite tests our flow, not third-party fonts, maps or analytics uptime.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname.startsWith('/api/')) return route.continue();
    return route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('qs_consent_v2', JSON.stringify({ necessary: true, analytics: false, marketing: false, preferences: false, updatedAt: new Date().toISOString(), version: 2 }));
    sessionStorage.setItem('helpfli.founding_popup.shown_this_session', '1');
  });
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = {};
    if (path === '/api/discovery/config') data = { ...config, externalMode: options.uiKit ? 'ui_kit' : 'places_api', enabled: options.enabled !== false, mail: { ...config.mail, enabled: options.mail !== false } };
    if (path === '/api/discovery/config' && options.expanded) data = { ...(data as object), expanded: true,
      categories: [...config.categories.map(c => c.id === 'agd' ? { ...c, id: 'agd-rtv' } : c), { id: 'sprzatanie', label: 'Sprzątanie' }],
      cities: [...config.cities, { id: 'krakow', label: 'Kraków' }, { id: 'wroclaw', label: 'Wrocław' }] };
    if (path === '/api/discovery/config' && options.nationwide) {
      const saved = { ...process.env };
      try { Object.assign(process.env, { DISCOVERY_ENABLED: '1', DISCOVERY_EXPANDED_ENABLED: '1' }); data = { ...realPublicConfig(), mail: { enabled: false } }; }
      finally { process.env = saved; }
    }
    if (path === '/api/discovery/locations') {
      if (options.locationsFailure) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Źródło miejscowości chwilowo niedostępne.' }) });
      const input = route.request().postDataJSON();
      data = { items: input.point || /targ|targu/i.test(input.query || '') ? [
        { ...town, token: signLocation(town) },
        { ...town, id: 'simc:0157434', admin: 'Stary Targ, sztumski, POMORSKIE', center: { lat: 53.898, lng: 19.185 }, token: signLocation({ ...town, id: 'simc:0157434', admin: 'POMORSKIE', center: { lat: 53.898, lng: 19.185 } }) },
      ] : [] };
    }
    if (path === '/api/discovery/intent') {
      // Real conversation state machine, fake model. Never load backend .env.
      const saved = { ...process.env };
      try {
        Object.assign(process.env, { DISCOVERY_ENABLED: '1', DISCOVERY_EXPANDED_ENABLED: '1' });
        data = await realAssist(route.request().postDataJSON(), { classify: async () => null });
      } finally { process.env = saved; }
    }
    if (path === '/api/health/csrf-token') data = { csrfToken: 'test-csrf-token' };
    if (path === '/api/discovery/search') data = options.failure
      ? { ...result, status: 'partial', resultCount: 1, sources: { helpfli: result.sources.helpfli, external: { status: 'unavailable', results: [] } } } : options.uiKit
        ? { ...result, status: 'partial', resultCount: 1, sources: { helpfli: { status: 'ok', results: [{ ...internal, position: { lat: 52.23, lng: 21.01 } }] }, external: { status: 'client_required', renderer: 'places_ui_kit', results: [], request: { textQuery: 'hydraulik Warszawa', maxResultCount: 5, locationRestriction: { south: 52.09, north: 52.37, west: 20.85, east: 21.28 } } } } } : result;
    if (path === '/api/discovery/search' && options.web) {
      const input = route.request().postDataJSON();
      const cityLabel = input.city === 'krakow' ? 'Kraków' : input.city === 'wroclaw' ? 'Wrocław' : 'Warszawa';
      data = { ...result, resultCount: 2, criteria: { category: input.category, categoryLabel: ['agd', 'agd-rtv'].includes(input.category) ? 'Naprawa AGD' : input.category === 'sprzatanie' ? 'Sprzątanie' : 'Hydraulika', city: cityLabel },
        sources: { helpfli: { status: 'ok', results: [internal] }, external: { status: 'disabled', results: [] }, brave: { status: 'ok' }, partner: { status: 'disabled' } },
        businesses: [{ source: 'website', sourceId: 'native-business', name: 'Firma z własną stroną', listingType: 'business', registrationStatus: 'not_linked', verified: false,
          phone: '+48121234567', position: { lat: 50.06, lng: 19.94 }, address: `${cityLabel}, Testowa 1`,
          matching: { score: 85, reasons: ['Źródło wskazuje zgodność z usługą'], missing: [] }, provenance: [{ source: 'website', url: 'https://company.example/', checkedAt: '2026-12-01T10:00:00Z' }] }] };
    }
    if (path === '/api/discovery/search' && options.nationwide) {
      const saved = { ...process.env };
      try {
        process.env.DISCOVERY_EXPANDED_ENABLED = '1';
        const parsed = realParseSearch(route.request().postDataJSON());
        if (parsed.error) return route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ message: parsed.error }) });
        data = { ...result, businesses: [], resultCount: 1, sources: { helpfli: result.sources.helpfli, external: { status: 'disabled', results: [] } },
          criteria: { category: parsed.category.id, categoryLabel: parsed.category.label, service: parsed.service?.id || '', serviceLabel: parsed.service?.label || '', city: parsed.city.label,
            center: parsed.city.center, radiusKm: parsed.city.radiusKm, locationAdmin: parsed.city.admin } };
      } finally { process.env = saved; }
    }
    if (path === '/api/discovery/subscriptions') data = { message: 'Sprawdź e-mail z potwierdzeniem.' };
    if (path === '/api/discovery/subscriptions/confirm') data = { ok: true, message: 'Adres został potwierdzony.' };
    if (path === '/api/services') data = [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
}
test('new landing hand-off searches once, separates sources and preserves order description', async ({ page }) => {
  await prepare(page);
  let requests = 0;
  page.on('request', request => { if (new URL(request.url()).pathname === '/api/discovery/search') requests++; });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('W czym potrzebujesz pomocy?').fill('Cieknie kran w kuchni i potrzebuję naprawy.');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  await expect(page).toHaveURL(/\/home\?view=map&source=discovery$/);
  await expect(page.getByRole('heading', { name: 'Wykonawcy Helpfli', exact: true })).toBeVisible();
  await expect(page.getByText('Brak opinii Helpfli', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Firmy spoza Helpfli' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Dane kontaktowe w Google Maps' })).toHaveAttribute('href', external.sourceUrl);
  expect(requests).toBe(1);
  await page.getByRole('button', { name: 'Opisz zadanie bezpłatnie', exact: true }).click();
  await expect(page).toHaveURL(/create-order\?source=discovery/);
  await expect(page.locator('#order-description')).toHaveValue('Cieknie kran w kuchni i potrzebuję naprawy.');
});

test('all canonical services are selectable; same-name small towns stay distinct and exact service reaches the order draft', async ({ page }) => {
  await prepare(page, { nationwide: true, mail: false });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('combobox', { name: 'Kategoria', exact: true }).locator('option')).toHaveCount(34);
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('agd-rtv');
  await page.getByRole('combobox', { name: 'Usługa / podkategoria', exact: true }).selectOption('agd-rtv-naprawa-rtv');
  await page.getByLabel('W czym potrzebujesz pomocy?').fill('Telewizor nie włącza się.');
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców', exact: true })).toBeDisabled();
  await page.getByRole('textbox', { name: 'Miejscowość wyszukiwania', exact: true }).fill('Nowy Targ');
  await expect(page.getByRole('list', { name: 'Pasujące miejscowości' })).toBeVisible();
  await page.getByRole('button', { name: /Nowy Targ.*MAŁOPOLSKIE/ }).click();
  await page.getByRole('combobox', { name: 'Promień wyszukiwania', exact: true }).selectOption('50');
  const pendingSearch = page.waitForRequest(r => new URL(r.url()).pathname === '/api/discovery/search');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  const input = (await pendingSearch).postDataJSON();
  expect(input).toMatchObject({ category: 'agd-rtv', service: 'agd-rtv-naprawa-rtv', city: 'Nowy Targ', radiusKm: 50 });
  expect(input.location.token).toBeTruthy();
  await expect(page.getByRole('heading', { name: 'Naprawa RTV · Nowy Targ', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Opisz zadanie bezpłatnie', exact: true }).click();
  await expect(page.getByLabel('Wybrana usługa', { exact: true })).toHaveValue('AGD i RTV - Naprawa RTV');
  await expect(page.locator('#order-description')).toHaveValue('Telewizor nie włącza się.');
  await page.reload();
  await expect(page.getByLabel('Wybrana usługa', { exact: true })).toHaveValue('AGD i RTV - Naprawa RTV');
});

test('assistant narrows a service and small town without guessing; switching mode keeps the confirmed selection', async ({ page }) => {
  await prepare(page, { nationwide: true, mail: false });
  await page.goto('/home?view=map&source=discovery', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Porozmawiaj z asystentem AI', exact: true }).click();
  await page.getByLabel('Wiadomość do asystenta').fill('Naprawa RTV w Nowym Targu');
  await page.getByRole('button', { name: 'Wyślij wiadomość', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Usługa / podkategoria', exact: true })).toHaveValue('agd-rtv-naprawa-rtv');
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców z rozmowy' })).toBeDisabled();
  await page.getByRole('button', { name: /Nowy Targ.*MAŁOPOLSKIE/ }).click();
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców z rozmowy' })).toBeEnabled();
  await page.getByRole('button', { name: 'Wybierz sam', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Usługa / podkategoria', exact: true })).toHaveValue('agd-rtv-naprawa-rtv');
  await expect(page.getByRole('textbox', { name: 'Miejscowość wyszukiwania', exact: true })).toHaveValue('Nowy Targ');
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('elektryka');
  await expect(page.getByRole('combobox', { name: 'Usługa / podkategoria', exact: true })).toHaveValue('');
  await page.getByRole('textbox', { name: 'Miejscowość wyszukiwania', exact: true }).fill('Inna wieś');
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców', exact: true })).toBeDisabled();
});

test('GPS suggests localities but requires an explicit, keyboard-accessible choice', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 49.4775, longitude: 20.032 });
  await prepare(page, { nationwide: true, mail: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/find', { waitUntil: 'domcontentloaded' });
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('hydraulika');
  const request = page.waitForRequest(r => new URL(r.url()).pathname === '/api/discovery/locations');
  await page.getByRole('button', { name: 'Użyj mojej lokalizacji', exact: true }).click();
  expect((await request).postDataJSON().point).toMatchObject({ lat: 49.4775, lng: 20.032 });
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców', exact: true })).toBeDisabled();
  const choice = page.getByRole('button', { name: /Nowy Targ.*MAŁOPOLSKIE/ });
  await choice.focus(); await choice.press('Enter');
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców', exact: true })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

test('location provider outage never substitutes Warsaw or enables a search with unconfirmed text', async ({ page }) => {
  await prepare(page, { nationwide: true, locationsFailure: true, mail: false });
  await page.goto('/find', { waitUntil: 'domcontentloaded' });
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('hydraulika');
  await page.getByRole('textbox', { name: 'Miejscowość wyszukiwania', exact: true }).fill('Nowy Targ');
  await expect(page.getByRole('alert')).toContainText('Źródło miejscowości chwilowo niedostępne');
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców', exact: true })).toBeDisabled();
  await expect(page.getByRole('textbox', { name: 'Miejscowość wyszukiwania', exact: true })).toHaveValue('Nowy Targ');
});

test('real assistant asks for missing city, then searches multiple sources without auto-publishing', async ({ page }) => {
  await prepare(page, { expanded: true, mail: false, web: true });
  let published = 0;
  page.on('request', r => { if (new URL(r.url()).pathname === '/api/orders' && r.method() === 'POST') published++; });
  await page.goto('/home?view=map&source=discovery', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Porozmawiaj z asystentem AI', exact: true }).click();
  // The manual form's visible default city can be cleared explicitly in chat.
  await page.getByRole('combobox', { name: 'Miasto wyszukiwania', exact: true }).selectOption('');
  await page.getByLabel('Wiadomość do asystenta').fill('Pralka nie odprowadza wody.');
  await page.getByRole('button', { name: 'Wyślij wiadomość', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('W jakim mieście');
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców z rozmowy' })).toBeDisabled();
  await page.getByLabel('Wiadomość do asystenta').fill('W Krakowie');
  await page.getByRole('button', { name: 'Wyślij wiadomość', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców z rozmowy' })).toBeEnabled();
  const search = page.waitForRequest(r => new URL(r.url()).pathname === '/api/discovery/search');
  await page.getByRole('button', { name: 'Znajdź wykonawców z rozmowy' }).click();
  expect((await search).postDataJSON()).toMatchObject({ category: 'agd-rtv', city: 'krakow' });
  await expect(page.getByRole('heading', { name: 'Firmy i strony z innych źródeł' })).toBeVisible();
  const business = page.locator('#business-native-business');
  await expect(business.getByRole('button', { name: 'Zapytaj o ofertę' })).toHaveCount(0);
  await expect(business.getByRole('link', { name: '+48121234567' })).toHaveCount(0);
  await business.getByRole('button', { name: 'Pokaż dostępny kontakt' }).click();
  await expect(business.getByRole('link', { name: '+48121234567' })).toHaveAttribute('href', 'tel:+48121234567');
  await business.getByRole('button', { name: 'Pokaż na mapie' }).click();
  await expect(page).toHaveURL(/\/home\?view=map&source=discovery$/);
  await expect(page.getByRole('button', { name: 'Zapytaj o ofertę', exact: true })).toHaveCount(1);
  expect(published).toBe(0);
});
test('assistant creates only a reviewable draft, and changing mode preserves the customer need', async ({ page }) => {
  await prepare(page, { expanded: true, mail: false, web: true });
  let searches = 0, published = 0;
  page.on('request', r => { const p = new URL(r.url()).pathname; if (p === '/api/discovery/search') searches++; if (p === '/api/orders' && r.method() === 'POST') published++; });
  await page.goto('/home?view=map&source=discovery', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('W czym potrzebujesz pomocy?').fill('Potrzebuję sprzątania mieszkania po remoncie.');
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('sprzatanie');
  await page.getByRole('combobox', { name: 'Miasto', exact: true }).selectOption('wroclaw');
  await page.getByRole('button', { name: 'Porozmawiaj z asystentem AI', exact: true }).click();
  await expect(page.getByLabel('Wiadomość do asystenta')).toHaveValue('Potrzebuję sprzątania mieszkania po remoncie.');
  await page.getByRole('button', { name: 'Przygotuj zlecenie z rozmowy' }).click();
  await expect(page).toHaveURL(/create-order\?source=discovery/);
  await expect(page.locator('#order-description')).toHaveValue('Potrzebuję sprzątania mieszkania po remoncie.');
  expect(searches).toBe(0); expect(published).toBe(0);
});
test('ambiguous assistant request clears previous category instead of searching with a stale choice', async ({ page }) => {
  await prepare(page, { expanded: true, mail: false, web: true });
  await page.goto('/home?view=map&source=discovery', { waitUntil: 'domcontentloaded' });
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('hydraulika');
  await page.getByRole('button', { name: 'Porozmawiaj z asystentem AI', exact: true }).click();
  await page.getByLabel('Wiadomość do asystenta').fill('Hydraulik i elektryk w Warszawie');
  await page.getByRole('button', { name: 'Wyślij wiadomość', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('kilka usług');
  await expect(page.getByRole('combobox', { name: 'Usługa do wyszukania' })).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców z rozmowy' })).toBeDisabled();
});
test('authenticated client can request a registered provider offer, but search does not auto-send it', async ({ page }) => {
  await prepare(page, { expanded: true, mail: false, web: true });
  const client = { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Klient testowy', email: 'client@example.test', role: 'client', isEmailVerified: true };
  await page.addInitScript(user => { localStorage.setItem('token', 'synthetic-token'); localStorage.setItem('user', JSON.stringify(user)); }, client);
  await page.route('**/api/auth/me', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(client) }));
  let published = 0;
  page.on('request', r => { if (new URL(r.url()).pathname === '/api/orders' && r.method() === 'POST') published++; });
  await page.goto('/home?view=map&source=discovery', { waitUntil: 'domcontentloaded' });
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('hydraulika');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  await expect(page.getByRole('heading', { name: internal.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Zapytaj o ofertę', exact: true }).click();
  await expect(page).toHaveURL(/create-order\?source=discovery/);
  await expect(page.getByText(/Wybrany wykonawca:/)).toContainText(internal.name);
  expect(published).toBe(0);
});

async function mockUiKit(page: Page, fail = false) {
  await page.addInitScript(({ fail }) => {
    (window as any).__uiSearches = 0;
    class SearchRequest extends HTMLElement {
      set textQuery(value: string) {
        (window as any).__uiSearches++;
        (window as any).__canonicalSearch = value;
        const search: any = this.closest('gmp-place-search');
        if (fail) { search.dispatchEvent(new Event('gmp-error')); return; }
        search.places = [{ id: 'real-external-id', location: { lat: () => 52.25, lng: () => 21.04 } }];
        const button = document.createElement('button'); button.textContent = 'Zewnętrzna Firma Testowa';
        button.addEventListener('click', () => {
          const event: any = new Event('gmp-select'); event.place = search.places[0]; search.dispatchEvent(event);
        });
        search.append(button); search.dispatchEvent(new Event('gmp-load'));
      }
    }
    class DetailsRequest extends HTMLElement {
      set place(id: string) {
        const root = this.parentElement!;
        const text = document.createElement('p'); text.textContent = `Dane firmy na stronie: ${id}`;
        const phone = document.createElement('a'); phone.href = 'tel:+48221234567'; phone.textContent = '+48 22 123 45 67';
        root.append(text, phone);
      }
    }
    customElements.define('gmp-place-text-search-request', SearchRequest);
    customElements.define('gmp-place-details-place-request', DetailsRequest);
    (window as any).google = { maps: { importLibrary: async () => ({}) } };
  }, { fail });
}
test('external results and phone details stay on Home and the existing Leaflet map with mail disabled', async ({ page }) => {
  await prepare(page, { uiKit: true, mail: false });
  await mockUiKit(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('W czym potrzebujesz pomocy?').fill('Cieknie kran. Prywatny telefon 987654321.');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  await expect(page).toHaveURL(/\/home\?view=map&source=discovery$/);
  await expect(page.getByRole('region', { name: 'Mapa wyników Helpfli' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Testowa', exact: true })).toBeVisible();
  const marker = page.locator('.external-provider-pin[title="Firma zewnętrzna 1"]');
  await expect(marker).toBeVisible();
  await marker.click();
  await expect(page.getByText('Dane firmy na stronie: real-external-id', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '+48 22 123 45 67', exact: true })).toHaveAttribute('href', 'tel:+48221234567');
  await expect(page).toHaveURL(/\/home\?view=map&source=discovery$/);
  await expect(page.getByLabel('Adres e-mail', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Dane kontaktowe w Google Maps' })).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__uiSearches)).toBe(1);
  expect(await page.evaluate(() => (window as any).__canonicalSearch)).toBe('hydraulik Warszawa');
  await page.getByTitle(internal.name, { exact: true }).click();
  await expect(page.locator('.leaflet-popup').getByText('Brak opinii', { exact: true })).toBeVisible();
});
test('UI Kit error preserves Helpfli cards and never invents external markers or redirects', async ({ page }) => {
  await prepare(page, { uiKit: true, mail: false }); await mockUiKit(page, true);
  await page.goto('/home?view=map&source=discovery', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('region', { name: 'Mapa wyników Helpfli' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('hydraulika');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  await expect(page.getByText(/Firm zewnętrznych nie udało się teraz wczytać/)).toBeVisible();
  await expect(page.getByRole('link', { name: internal.name })).toBeVisible();
  await expect(page.locator('.external-provider-pin')).toHaveCount(0);
});
test('mobile embedded map and external cards do not overflow the page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page, { uiKit: true, mail: false }); await mockUiKit(page);
  await page.goto('/home?view=map&source=discovery', { waitUntil: 'domcontentloaded' });
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('hydraulika');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Zewnętrzna Firma Testowa', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});
test('source failure preserves usable profiles and does not fabricate external results', async ({ page }) => {
  await prepare(page, { failure: true });
  await page.goto('/find', { waitUntil: 'domcontentloaded' });
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('hydraulika');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  await expect(page.getByText(/Wyniki są niepełne/)).toBeVisible();
  await expect(page.getByRole('link', { name: internal.name })).toBeVisible();
  await expect(page.getByText(external.name, { exact: true })).toHaveCount(0);
});
test('kill switch keeps old landing and map accessible', async ({ page }) => {
  await prepare(page, { enabled: false });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Znajdź wykonawców', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Dodaj zlecenie bezpłatnie', exact: true })).toBeVisible();
  await page.goto('/find', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/Pilotaż nowego wyszukiwania jest obecnie niedostępny/)).toBeVisible();
});
test('client can request link without marketing; provider invitation requires separate consent', async ({ page }) => {
  await prepare(page);
  await page.goto('/find', { waitUntil: 'domcontentloaded' });
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('hydraulika');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  await page.getByLabel('Adres e-mail', { exact: true }).fill('test@example.test');
  await expect(page.getByRole('checkbox', { name: /Chcę otrzymywać/ })).not.toBeChecked();
  const pendingRequest = page.waitForRequest(r => new URL(r.url()).pathname === '/api/discovery/subscriptions');
  await page.getByRole('button', { name: 'Wyślij potwierdzenie na e-mail' }).click();
  expect((await pendingRequest).postDataJSON().marketingConsent).toBe(false);
  await page.getByRole('combobox', { name: 'Co chcesz otrzymać?' }).selectOption('provider');
  await expect(page.getByRole('button', { name: 'Wyślij potwierdzenie na e-mail' })).toBeDisabled();
  await page.getByRole('checkbox', { name: /Chcę otrzymywać/ }).check();
  await expect(page.getByRole('button', { name: 'Wyślij potwierdzenie na e-mail' })).toBeEnabled();
});
test('email scanners cannot confirm via GET; token is removed before telemetry', async ({ page }) => {
  await prepare(page);
  const token = `${'a'.repeat(64)}.${'b'.repeat(32)}.${'c'.repeat(64)}`;
  let confirms = 0;
  page.on('request', r => { if (new URL(r.url()).pathname === '/api/discovery/subscriptions/confirm') confirms++; });
  await page.goto(`/find/confirm#token=${token}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Potwierdzam adres e-mail' })).toBeVisible();
  expect(new URL(page.url()).hash).toBe(''); expect(confirms).toBe(0);
  await page.getByRole('button', { name: 'Potwierdzam adres e-mail' }).click();
  await expect(page.getByRole('status')).toContainText('Adres został potwierdzony'); expect(confirms).toBe(1);
});
test('Google receives only the search origin, while email links send no referrer and SPA restores search policy', async ({ page }) => {
  await prepare(page, { mail: false });
  const referrers: (string | null)[] = [];
  // Intercept the request locally: no real Google call, API key or billing.
  await page.route('https://maps.googleapis.com/helpfli-referrer-probe', async route => {
    referrers.push((await route.request().allHeaders()).referer || null);
    await route.fulfill({ status: 200, contentType: 'text/plain', body: 'test' });
  });
  const probe = () => page.evaluate(() => fetch('https://maps.googleapis.com/helpfli-referrer-probe', { mode: 'no-cors' }).then(() => null));
  await page.goto('/find?private=test-description', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('head meta[name="referrer"]')).toHaveAttribute('content', 'strict-origin-when-cross-origin');
  await probe();
  expect(referrers[0]).toBe(`${new URL(page.url()).origin}/`);

  const token = `${'a'.repeat(64)}.${'b'.repeat(32)}.${'c'.repeat(64)}`;
  await page.goto(`/find/confirm#token=${token}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Potwierdzam adres e-mail' })).toBeVisible();
  await expect(page.locator('head meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
  await probe();
  expect(referrers[1]).toBeNull();

  await page.getByRole('link', { name: 'Przejdź do wyszukiwania', exact: true }).click();
  await expect(page.locator('head meta[name="referrer"]')).toHaveAttribute('content', 'strict-origin-when-cross-origin');
  await probe();
  expect(referrers[2]).toBe(`${new URL(page.url()).origin}/`);
});

test('mobile discovery has no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page);
  await page.goto('/find', { waitUntil: 'domcontentloaded' });
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('hydraulika');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Firmy spoza Helpfli' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

async function seedUnrelatedDraft(page: Page) {
  await page.evaluate(() => localStorage.setItem('helpfli_order_draft_v1', JSON.stringify({
    version: 1, savedAt: Date.now(), expiresAt: Date.now() + 86400000,
    draft: { service: 'stara-usluga', description: 'Poprzednie zadanie', location: 'Kraków', orderType: 'direct',
      paymentPreference: 'external', selectedProvider: { id: '999999999999999999999999', name: 'Stary wykonawca' } },
  })));
}
async function readDraft(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('helpfli_order_draft_v1') || '{}').draft);
}
test('new open request does not inherit provider, service or payment mode from an unrelated draft', async ({ page }) => {
  await prepare(page);
  await page.goto('/find', { waitUntil: 'domcontentloaded' });
  await seedUnrelatedDraft(page);
  await page.getByRole('combobox', { name: 'Kategoria', exact: true }).selectOption('hydraulika');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  await page.getByRole('button', { name: 'Opisz zadanie bezpłatnie', exact: true }).click();
  await expect(page).toHaveURL(/create-order\?source=discovery/);
  await expect.poll(async () => (await readDraft(page))?.discoveryEntryId).toBe('test-search:open');
  const draft = await readDraft(page);
  expect(draft.orderType).toBe('open'); expect(draft.service).toBe('');
  expect(draft.selectedProvider).toBeNull(); expect(draft.paymentPreference).toBe('system');
  await expect(page.getByText('Stary wykonawca', { exact: false })).toHaveCount(0);
});
test('selected provider is preserved and own edited draft resumes after reload', async ({ page }) => {
  await prepare(page);
  await page.route(`**/api/user-services/provider/${internal.providerId}`, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
    { _id: '111111111111111111111111', slug: 'hydraulika-naprawa-wycieku', parent_slug: 'hydraulika', name_pl: 'Naprawa wycieku' },
  ]) }));
  await page.goto('/find', { waitUntil: 'domcontentloaded' });
  await seedUnrelatedDraft(page);
  await page.getByLabel('W czym potrzebujesz pomocy?').fill('Potrzebuję naprawy cieknącego kranu.');
  await page.getByRole('button', { name: 'Znajdź wykonawców', exact: true }).click();
  await page.getByRole('button', { name: 'Zapytaj o ofertę', exact: true }).click();
  await expect(page).toHaveURL(/create-order\?source=discovery/);
  await expect(page.getByText(/Wybrany wykonawca:/)).toContainText(internal.name);
  await expect.poll(async () => (await readDraft(page))?.selectedProvider?.id).toBe(internal.providerId);
  expect((await readDraft(page)).service).toBe('');
  await page.locator('#order-description').fill('Zmieniony opis: potrzebuję naprawy cieknącego kranu jutro.');
  await expect.poll(async () => (await readDraft(page))?.description).toBe('Zmieniony opis: potrzebuję naprawy cieknącego kranu jutro.');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#order-description')).toHaveValue('Zmieniony opis: potrzebuję naprawy cieknącego kranu jutro.');
  await expect(page.getByText(/Wybrany wykonawca:/)).toContainText(internal.name);
});
