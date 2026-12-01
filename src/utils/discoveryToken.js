let capturedToken = '';
let capturedPath = '';

// Clear the bearer-like fragment before any analytics/error recorder starts.
// Keep it only in module memory, never localStorage, URL query or telemetry.
export function captureDiscoveryToken() {
  if (!/^\/find\/(confirm|unsubscribe)\/?$/.test(window.location.pathname)) return;
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
  if (token) {
    capturedToken = token;
    capturedPath = window.location.pathname;
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }
}
export function getDiscoveryToken() {
  captureDiscoveryToken();
  return capturedPath === window.location.pathname ? capturedToken : '';
}
export function clearDiscoveryToken() { capturedToken = ''; capturedPath = ''; }
