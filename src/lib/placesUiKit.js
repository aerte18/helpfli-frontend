let loading;
export function loadPlacesUiKit() {
  if (globalThis.google?.maps?.importLibrary) return globalThis.google.maps.importLibrary('places');
  if (loading) return loading;
  const key = import.meta.env.VITE_DISCOVERY_MAPS_BROWSER_KEY;
  if (!key) return Promise.reject(new Error('places_ui_kit_not_configured'));
  loading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const callback = '__helpfliPlacesReady';
    let finished = false;
    const finish = error => {
      if (finished) return;
      finished = true;
      clearTimeout(timer); delete globalThis[callback];
      if (error) { script.remove(); loading = null; reject(new Error('places_ui_kit_unavailable')); }
      else if (!globalThis.google?.maps?.importLibrary) { loading = null; reject(new Error('places_ui_kit_unavailable')); }
      else globalThis.google.maps.importLibrary('places').then(resolve, () => { loading = null; reject(new Error('places_ui_kit_unavailable')); });
    };
    const timer = setTimeout(() => finish(true), 10000);
    globalThis[callback] = () => finish(false);
    const params = new URLSearchParams({ key, v: 'weekly', loading: 'async', language: 'pl', region: 'PL', callback });
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true; script.onerror = () => finish(true);
    document.head.append(script);
  });
  return loading;
}

// Only permitted map identifiers/coordinates leave the Google UI component.
// Names, addresses, contact data and reviews stay in the original UI Kit.
export function uiKitPoints(places, bounds = { south: 52.09, north: 52.37, west: 20.85, east: 21.28 }, limit = 5) {
  const seen = new Set();
  const max = Number.isInteger(limit) ? Math.min(20, Math.max(1, limit)) : 5;
  return (Array.isArray(places) ? places : []).slice(0, max).flatMap(place => {
    if (typeof place?.id !== 'string' || !/^[a-zA-Z0-9_-]{1,256}$/.test(place.id) || seen.has(place.id)) return [];
    const lat = typeof place.location?.lat === 'function' ? place.location.lat() : place.location?.lat;
    const lng = typeof place.location?.lng === 'function' ? place.location.lng() : place.location?.lng;
    // Current pilot boundary; never make up a pin or infer a service area.
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < bounds.south || lat > bounds.north || lng < bounds.west || lng > bounds.east) return [];
    seen.add(place.id);
    return [{ id: place.id, lat, lng }];
  });
}
