const KEY = 'helpfli_quote_draft_v1';
export function loadQuoteDraft(providerId) {
  try { const saved = JSON.parse(localStorage.getItem(KEY)); return saved?.expiresAt > Date.now() && saved.providerId === String(providerId) ? saved : null; } catch { return null; }
}
export function saveQuoteDraft(providerId, values) {
  try { localStorage.setItem(KEY, JSON.stringify({ providerId: String(providerId), serviceId: String(values.serviceId || '').slice(0, 128), description: String(values.description || '').slice(0, 2000), budget: String(values.budget || '').slice(0, 20), preferredTime: String(values.preferredTime || '').slice(0, 200), expiresAt: Date.now() + 86400000 })); return true; } catch { return false; }
}
export function clearQuoteDraft() { try { localStorage.removeItem(KEY); } catch { /* Optional local draft. */ } }
