import { apiUrl } from './apiUrl';

export async function postDiscovery(path, body, signal) {
  const tokenResponse = await fetch(apiUrl('/api/health/csrf-token'), { credentials: 'include', signal });
  if (!tokenResponse.ok) throw new Error('Nie udało się rozpocząć operacji. Spróbuj ponownie.');
  const { csrfToken } = await tokenResponse.json();
  const response = await fetch(apiUrl(`/api/discovery/${path}`), {
    method: 'POST', credentials: 'include', signal,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Nie udało się wykonać operacji. Spróbuj ponownie.');
  return result;
}
