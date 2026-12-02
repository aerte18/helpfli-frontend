import { apiUrl } from "@/lib/apiUrl";
import { useState, useEffect } from "react";
import { loadQuoteDraft, saveQuoteDraft, clearQuoteDraft } from '../utils/quoteDraft';
import { useNavigate } from "react-router-dom";
import { X, MessageSquare, DollarSign, Clock } from "lucide-react";
import ModalDialog from "./ui/ModalDialog";

const readToken = () => { try { return localStorage.getItem('token'); } catch { return null; } };
const authHeaders = () => {
  const token = readToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export default function AskQuoteModal({ open, onClose, provider, service }) {
  const navigate = useNavigate();
  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState("");
  const [preferredTime, setPreferredTime] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const providerId = provider?._id || provider?.id;
  useEffect(() => {
    if (!open) return;
    const saved = loadQuoteDraft(providerId);
    setDescription(saved?.description || ''); setBudget(saved?.budget || ''); setPreferredTime(saved?.preferredTime || ''); setError('');
  }, [open, providerId]);
  const continueWithAccount = (login = false) => {
    if (!saveQuoteDraft(providerId, { description, budget, preferredTime, serviceId: service })) { setError('Nie można zapisać treści na tym urządzeniu. Skopiuj opis i włącz pamięć witryny przed logowaniem.'); return; }
    const next = `/provider/${encodeURIComponent(providerId)}?quote=1`;
    onClose?.(); navigate(`/${login ? 'login' : 'register'}?next=${encodeURIComponent(next)}`);
  };

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!readToken()) { continueWithAccount(); return; }
    setSubmitting(true);
    try {
      const providerId = provider?._id || provider?.id;
      const serviceId =
        service ||
        provider?.topServiceId ||
        provider?.serviceId ||
        (provider?.services?.[0]?._id ? String(provider.services[0]._id) : null) ||
        (provider?.services?.[0] ? String(provider.services[0]) : null);

      if (!providerId) {
        throw new Error("Brak danych wykonawcy.");
      }

      const res = await fetch(apiUrl("/api/orders/quote-draft"), {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          providerId,
          ...(serviceId ? { serviceId } : {}),
          source: 'ask_quote_modal',
          ...(description?.trim() ? { description: description.trim() } : {}),
          ...(budget ? { budget: Number(budget) } : {}),
          ...(preferredTime?.trim() ? { preferredTime: preferredTime.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (res.status === 401) { continueWithAccount(true); return; }
      if (!res.ok) throw new Error(data?.error || data?.message || "Błąd wysyłania zapytania.");

      const orderId = data?.orderId || data?._id;
      if (!orderId) {
        throw new Error("Nie udało się utworzyć konwersacji.");
      }

      onClose?.();
      clearQuoteDraft();
      navigate(`/orders/${orderId}?tab=chat&mode=quote`);
    } catch (err) {
      setError(err.message || "Błąd wysyłania zapytania.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="ask-quote-title"
      overlayClassName="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      panelClassName="w-full max-w-2xl bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden"
    >
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white/20 rounded-lg">
                <MessageSquare className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 id="ask-quote-title" className="text-xl font-bold text-white">
                  Zapytaj o wycenę
                </h3>
                <p className="text-sm text-blue-100 mt-0.5">
                  {provider?.name}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/20 transition-colors text-white"
              aria-label="Zamknij"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          {!readToken() && <p className="mb-4 text-sm text-slate-600">Napisz zapytanie bez konta. Przy kontynuacji zapiszemy treść i poprosimy o zalogowanie lub rejestrację. Zapytanie wyślesz po powrocie do tego wykonawcy.</p>}
          <form onSubmit={submit} className="space-y-5">
            {/* Opis problemu */}
            <div>
              <label htmlFor="quote-description" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                Opisz krótko problem <span className="text-red-500">*</span>
              </label>
              <textarea
                id="quote-description"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full h-32 px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none"
                placeholder="Np. cieknący kran w łazience, potrzebny dojazd jutro…"
              />
              <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                Im więcej szczegółów, tym dokładniejsza wycena
              </p>
            </div>

            {/* Budżet i termin */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="quote-budget" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  <DollarSign className="w-4 h-4 inline mr-1" />
                  Budżet (zł)
                </label>
                <input
                  type="number"
                  id="quote-budget"
                  inputMode="numeric"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  placeholder="np. 200"
                />
              </div>
              <div>
                <label htmlFor="quote-time" className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  <Clock className="w-4 h-4 inline mr-1" />
                  Preferowany termin
                </label>
                <input
                  type="text"
                  value={preferredTime}
                  id="quote-time"
                  onChange={(e) => setPreferredTime(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                  placeholder="np. dzisiaj wieczór / jutro rano"
                />
              </div>
            </div>

            {/* Error message */}
            {error && (
              <div
                role="alert"
                aria-live="polite"
                className="rounded-lg border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-900/20 p-4"
              >
                <p className="text-sm font-medium text-red-700 dark:text-red-400">
                  {error}
                </p>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-5 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-lg hover:from-blue-700 hover:to-indigo-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-all disabled:opacity-60 disabled:cursor-not-allowed shadow-md hover:shadow-lg"
              >
                {submitting ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Wysyłanie…
                  </span>
                ) : (
                  readToken() ? "Wyślij zapytanie" : "Kontynuuj — potwierdź konto"
                )}
              </button>
            </div>
          </form>
        </div>
    </ModalDialog>
  );
}
