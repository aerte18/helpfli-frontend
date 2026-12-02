import { apiUrl } from "@/lib/apiUrl";
import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { serviceLabel } from "../../utils/serviceLabels";
import { createOrder } from "../../api/orders";
import LiveCameraAI from "../LiveCameraAI";
import ChatBubble, { TypingBubble } from "../ChatBubble";
import { Sparkles, X, Paperclip, Send, Video, Loader2, AlertTriangle, RotateCcw, History } from "lucide-react";
import { animateReplyText } from "../../utils/animateReply";
import ProviderMiniCards from "./ProviderMiniCards";
import ConciergeHistoryPanel from "./ConciergeHistoryPanel";
import { onAI, closeAI } from "../../ai/chat/bus";
import { companyAiChat } from "../../api/companies";
import { useTelemetry } from "../../hooks/useTelemetry";
import { extractAIReply, sanitizeHistoryContent } from "../../utils/extractAIReply";
import useUserLocation, { wantsDeviceLocation } from "../../hooks/useUserLocation";
import {
  getStoredChosenPath,
  setStoredChosenPath,
  pathFromChoiceLabel,
  stepSubtitle,
  cleanDescriptionText,
} from "../../utils/conciergeFlow";
import {
  ConciergeChoiceChips,
  ConciergeOrderSnippet,
  ConciergeSafetyHint,
  ConciergeDiagnosticHint,
} from "./ConciergeInlineHints";
import {
  buildAiAuthHeaders,
  fetchGuestAiUsage,
  guestSignupPath,
  isGuestAiSession,
} from "../../utils/guestAi";

const CLIENT_START_PROMPTS = [
  {
    label: "Potrzebuję fachowca do naprawy pralki",
    value: "Potrzebuję fachowca do naprawy pralki. Pomóż dobrać usługę, oszacować cenę i znaleźć najlepszych wykonawców.",
    tone: "provider"
  },
  {
    label: "Pokaż najlepszych hydraulików w okolicy",
    value: "Pokaż najlepszych hydraulików w mojej okolicy, najlepiej zweryfikowanych i z dobrymi opiniami.",
    tone: "provider"
  },
  {
    label: "Szukam wykonawcy PRO do naprawy AGD",
    value: "Szukam wykonawcy PRO do naprawy AGD. Pomóż znaleźć najlepiej dopasowanych providerów.",
    tone: "pro"
  },
  {
    label: "Ile kosztuje malowanie pokoju?",
    value: "Ile może kosztować malowanie pokoju i jak dobrze opisać zlecenie?",
    tone: "price"
  },
  {
    label: "Mam pilną awarię, co robić?",
    value: "Mam pilną awarię w domu. Pomóż ocenić ryzyko i znaleźć fachowca.",
    tone: "urgent"
  },
  {
    label: "Opisz problem za mnie i utwórz zlecenie",
    value: "Pomóż mi opisać problem, zadaj najważniejsze pytania i przygotuj zlecenie dla wykonawcy.",
    tone: "draft"
  },
  {
    label: "Użyj mojej lokalizacji",
    value: "Chcę użyć mojej aktualnej lokalizacji",
    tone: "urgent"
  }
];

const PROVIDER_START_PROMPTS = [
  {
    label: "Pokaż najlepsze zlecenia dla mnie",
    value: "Pokaż najlepsze zlecenia dla mnie i posortuj je według szansy wygranej.",
    tone: "provider",
    action: "provider_orders"
  },
  {
    label: "Pomóż wycenić ofertę",
    value: "Pomóż mi wycenić ofertę: uwzględnij zakres, dojazd, materiały i konkurencję.",
    tone: "price",
    action: "provider_ai"
  },
  {
    label: "Napisz odpowiedź do klienta",
    value: "Napisz profesjonalną odpowiedź do klienta z pytaniami o zakres, termin i budżet.",
    tone: "draft",
    action: "provider_ai"
  },
  {
    label: "Które zlecenie ma największą szansę?",
    value: "Które zlecenie ma największą szansę wygranej i dlaczego?",
    tone: "pro",
    action: "provider_orders"
  }
];

function providerPlanMeta(provider = {}) {
  const raw = String(provider.level || provider.providerTier || provider.plan || provider.package || '').toLowerCase();
  const isPro = Boolean(provider.isPro || provider.pro || raw.includes('pro') || raw.includes('premium') || raw.includes('business'));
  if (isPro) {
    return { label: 'PRO', className: 'bg-purple-100 text-purple-700 border-purple-200' };
  }
  if (provider.verified) {
    return { label: 'Zweryfikowany', className: 'bg-emerald-100 text-emerald-700 border-emerald-200' };
  }
  return null;
}

function providerTrustReasons(provider = {}) {
  const reasons = [];
  const plan = providerPlanMeta(provider);
  if (plan?.label === 'PRO') reasons.push('Pakiet PRO zwiększa widoczność, ale ranking nadal opiera się na dopasowaniu i jakości.');
  if (provider.verified) reasons.push('Zweryfikowany profil');
  if (provider.isAvailable) reasons.push('Szybka dostępność');
  if (provider.rating >= 4.5) reasons.push(`Dobre opinie: ${provider.rating.toFixed(1)}/5`);
  if (provider.completedOrders > 0) reasons.push(`${provider.completedOrders} realizacji`);
  return reasons;
}

function filePreviewUrl(file = {}) {
  const url = file.previewUrl || file.url || '';
  if (!url) return '';
  if (url.startsWith('blob:') || url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  return apiUrl(url);
}

function DiagnosticFlowCard({ flow, onHelped, onFailed }) {
  if (!flow) return null;
  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-blue-950">
        <Sparkles className="h-4 w-4 text-blue-600" />
        {flow.title || 'Szybka diagnoza'}
      </div>
      {Array.isArray(flow.causes) && flow.causes.length > 0 && (
        <div className="mb-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">Co może być przyczyną</div>
          <ul className="mt-1 space-y-1 text-xs text-blue-900">
            {flow.causes.slice(0, 4).map((cause, idx) => (
              <li key={`${cause}-${idx}`}>• {cause}</li>
            ))}
          </ul>
        </div>
      )}
      {Array.isArray(flow.steps) && flow.steps.length > 0 && (
        <div className="mb-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">Co możesz sprawdzić bezpiecznie</div>
          <ol className="mt-1 list-decimal space-y-1 pl-4 text-xs text-blue-900">
            {flow.steps.slice(0, 4).map((step, idx) => (
              <li key={`${step}-${idx}`}>{step}</li>
            ))}
          </ol>
        </div>
      )}
      <div className="rounded-lg border border-blue-100 bg-white px-3 py-2">
        <div className="text-xs font-semibold text-slate-900">{flow.helpedQuestion || 'Czy pomogło?'}</div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onHelped}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Tak, pomogło
          </button>
          <button
            type="button"
            onClick={onFailed}
            className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
          >
            Nie działa dalej
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Ujednolicony komponent Asystenta AI - używany wszędzie w aplikacji
 * Wspiera tryby: 'page' (pełna strona), 'modal' (modal overlay), 'inline' (wbudowany)
 */
export default function UnifiedAIConcierge({ 
  mode: initialMode = 'page', // 'page' | 'modal' | 'inline'
  open: initialOpen = true, 
  onClose, 
  seedQuery = "",
  onCreateOrder,
  attachBus = false // Czy nasłuchiwać na bus.openAI
}) {
  const [mode, setMode] = useState(initialMode);
  // Używaj prop open bezpośrednio jeśli nie jest attachBus (kontrolowany komponent)
  // W przeciwnym razie używaj stanu wewnętrznego
  const [internalOpen, setInternalOpen] = useState(initialOpen);
  const open = attachBus ? internalOpen : initialOpen;
  const [input, setInput] = useState(seedQuery || "");
  const [msgs, setMsgs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [showLiveCamera, setShowLiveCamera] = useState(false);
  const [submittingOneClick, setSubmittingOneClick] = useState(false);
  const [companyId, setCompanyId] = useState(null); // null = brak firmy, string = id firmy
  const [companyResolved, setCompanyResolved] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { trackSearch, trackProviderView, trackProviderContact, trackOrderFormStart } = useTelemetry();
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const hasOpenedModalRef = useRef(false);
  const seedSentRef = useRef("");
  /** Zdjęcia/pliki z całej sesji czatu — przenoszone do formularza zlecenia */
  const sessionAttachmentUrlsRef = useRef([]);
  const { location: deviceLocation, refresh: refreshDeviceLocation } = useUserLocation();
  const [showHistory, setShowHistory] = useState(false);
  const [sessionList, setSessionList] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [chosenPath, setChosenPath] = useState(() => getStoredChosenPath());
  const [guestUsage, setGuestUsage] = useState(null);
  const [showGuestSignupModal, setShowGuestSignupModal] = useState(false);

  const isGuestMode = !user && isGuestAiSession();
  const guestUsageView = guestUsage || (isGuestMode ? { remaining: 10, limit: 10, showWarning: false } : null);

  const promptGuestSignup = () => {
    setShowGuestSignupModal(true);
  };

  const refreshGuestUsage = async () => {
    if (!isGuestAiSession() || user) return;
    const usage = await fetchGuestAiUsage();
    if (usage) setGuestUsage(usage);
  };

  useEffect(() => {
    if (!open || user) return;
    refreshGuestUsage();
  }, [open, user]);

  // Dla użytkownika firmy: pobierz companyId (żeby pokazać Asystenta dla firmy zamiast klienta)
  useEffect(() => {
    if (!open) return;
    if (!user) {
      setCompanyId(null);
      setCompanyResolved(true);
      return;
    }
    const isCompanyUser = user.role === 'company_owner' || user.role === 'company_manager';
    if (!isCompanyUser) {
      setCompanyId(null);
      setCompanyResolved(true);
      return;
    }
    if (companyResolved) return;
    const token = localStorage.getItem('token');
    fetch(apiUrl(`/api/companies`), {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((r) => r.json())
      .then((data) => {
        const id = data.success && data.companies?.length ? data.companies[0]._id : null;
        setCompanyId(id);
        setCompanyResolved(true);
      })
      .catch(() => {
        setCompanyId(null);
        setCompanyResolved(true);
      });
  }, [user, open, companyResolved]);

  // Integracja z bus system (dla AIBar, AIAssistant, etc.)
  useEffect(() => {
    if (!attachBus) return;
    
    const unsubscribe = onAI((evt) => {
      if (evt.type === 'open') {
        setMode(evt.mode || 'modal');
        setInternalOpen(true);
        if (evt.prefill) setInput(evt.prefill);
      }
      if (evt.type === 'close') {
        setInternalOpen(false);
        if (onClose) onClose();
      }
    });
    
    return unsubscribe;
  }, [attachBus, onClose]);

  useEffect(() => {
    if (mode !== "modal" || !open) return undefined;
    document.body.classList.add("qs-ai-modal-open");
    return () => document.body.classList.remove("qs-ai-modal-open");
  }, [mode, open]);

  useEffect(() => {
    if (seedQuery && open) setInput(seedQuery);
  }, [seedQuery, open]);

  useEffect(() => {
    if (!open || companyId) return;
    refreshDeviceLocation();
  }, [open, companyId, refreshDeviceLocation]);

  const loadSessionList = async () => {
    const token = localStorage.getItem("token");
    if (!token) return;
    setSessionsLoading(true);
    try {
      const res = await fetch(apiUrl("/api/ai/concierge/sessions?limit=20"), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.ok) setSessionList(data.sessions || []);
    } catch (e) {
      console.warn("loadSessionList:", e);
    } finally {
      setSessionsLoading(false);
    }
  };

  const openHistory = () => {
    setShowHistory(true);
    loadSessionList();
  };

  const loadSession = async (sessionId) => {
    const token = localStorage.getItem("token");
    if (!token || !sessionId) return;
    setBusy(true);
    try {
      const res = await fetch(apiUrl(`/api/ai/concierge/sessions/${encodeURIComponent(sessionId)}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.message || "Błąd wczytywania");
      const restored = (data.messages || []).map((m) => ({
        role: m.role,
        text: m.role === "assistant" ? extractAIReply(m.text) : m.text,
        ts: m.ts ? new Date(m.ts).getTime() : Date.now(),
      }));
      setMsgs(restored.length ? restored : [{ role: "assistant", text: clientWelcome }]);
      setAnalysisResult(null);
      setCurrentSessionId(sessionId);
      try {
        localStorage.setItem("ai_concierge_session_id", sessionId);
      } catch {
        // ignore
      }
      setShowHistory(false);
    } catch (e) {
      console.error(e);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (open) return;
    // Przy kolejnym otwarciu ponownie rozpoznaj kontekst firmy.
    setCompanyId(null);
    setCompanyResolved(false);
    // Keep-alive: komponent zostaje w DOM po zamknięciu, więc jawnie
    // zamykamy kamerę, żeby nie trzymać streamu w tle.
    setShowLiveCamera(false);
  }, [open]);

  // Inicjalizacja AI – powitalna wiadomość zależna od roli (firma vs klient)
  const clientWelcome = isGuestMode
    ? "Cześć! 👋 Masz 10 darmowych zapytań do AI bez konta — opisz problem, a pomogę dobrać usługę i wykonawcę. Po rejestracji otrzymasz 50 zapytań miesięcznie."
    : "Cześć! 👋 W czym mogę pomóc? Opisz swój problem, a znajdę najlepszego wykonawcę w Twojej okolicy.";
  const companyWelcome = "Cześć! 👋 Jestem Asystentem AI dla Twojej firmy. Mogę podsumować zespół i obciążenie, podpowiedzieć komu przypisać zlecenie, wskazać gdzie są faktury i ustawienia. O co chcesz zapytać?";
  useEffect(() => {
    if (!open || msgs.length !== 0) return;
    if (!companyResolved) {
      setIsInitializing(true);
      return;
    }
    setIsInitializing(true);
    const timer = setTimeout(() => {
      setMsgs([{ role: "assistant", text: companyId ? companyWelcome : clientWelcome }]);
      setIsInitializing(false);
    }, 120);
    return () => clearTimeout(timer);
  }, [open, msgs.length, companyId, companyResolved]);

  // Auto-wysłanie seedQuery — czeka aż pojawi się wiadomość powitalna
  // (msgs.length === 1), wysyła dany seed tylko raz.
  useEffect(() => {
    if (!open || !seedQuery || !seedQuery.trim()) return undefined;
    if (msgs.length !== 1) return undefined;
    if (seedSentRef.current === seedQuery) return undefined;
    seedSentRef.current = seedQuery;
    const timer = setTimeout(() => ask(), 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, seedQuery, msgs.length]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy, analysisResult]);

  const filesToOrderAttachments = (files = []) =>
    files
      .map((f) => ({
        url: f.url,
        mimeType: f.mimeType || f.type || "image/jpeg",
        filename: f.name || f.filename || "zdjecie.jpg",
        size: f.size || 0,
      }))
      .filter((a) => a.url);

  const resetConversation = () => {
    const newSessionId = `session_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    setMsgs([{ role: "assistant", text: companyId ? companyWelcome : clientWelcome }]);
    setAnalysisResult(null);
    setInput("");
    setAttachedFiles([]);
    sessionAttachmentUrlsRef.current = [];
    setChosenPath(null);
    setStoredChosenPath(null);
    setBusy(false);
    setCurrentSessionId(newSessionId);
    try {
      localStorage.setItem("ai_concierge_session_id", newSessionId);
    } catch {
      // ignore
    }
  };

  const uploadFiles = async (files) => {
    if (!files || files.length === 0) return;
    if (isGuestMode) {
      promptGuestSignup();
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach(file => formData.append('files', file));
      const token = localStorage.getItem('token');
      const res = await fetch(apiUrl(`/api/ai/concierge/upload`), {
        method: "POST",
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (data.success) {
        const localFiles = Array.from(files);
        const enrichedFiles = (data.files || []).map((file, index) => ({
          ...file,
          previewUrl: localFiles[index]?.type?.startsWith('image/')
            ? URL.createObjectURL(localFiles[index])
            : null
        }));
        setAttachedFiles(prev => [...prev, ...enrichedFiles]);
      }
    } catch (error) {
      console.error('Upload error:', error);
    } finally {
      setUploading(false);
    }
  };

  const removeFile = (index) => {
    setAttachedFiles(prev => {
      const removed = prev[index];
      if (removed?.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const buildCreateOrderState = (draft = analysisResult?.orderDraft) => {
    const payload = draft?.orderPayload || {};
    const budget = payload.budget;
    const budgetValue =
      budget && typeof budget === "object"
        ? budget.max ?? budget.min ?? ""
        : budget ?? "";
    const description = cleanDescriptionText(
      draft?.providerBrief?.customerSummary || payload.description || input || [...msgs].reverse().find(m => m.role === 'user')?.text || 'Problem wykryty przez Asystenta AI'
    );
    const payloadAtt = filesToOrderAttachments(
      (payload.attachments || []).map((a) =>
        typeof a === "string" ? { url: a } : a
      )
    );
    const sessionAtt = filesToOrderAttachments(sessionAttachmentUrlsRef.current);
    const seen = new Set();
    const mergedAttachments = [...payloadAtt, ...sessionAtt].filter((a) => {
      if (seen.has(a.url)) return false;
      seen.add(a.url);
      return true;
    });
    const detailLines = draft?.extracted?.details || [];
    const serviceDetails = detailLines.length ? detailLines.join('; ') : '';
    const aiBrief = draft ? {
      source: 'concierge',
      providerBrief: draft.providerBrief || null,
      quality: draft.quality || null,
      safety: analysisResult?.safety || null,
      contextSnapshot: draft.contextSnapshot || {
        originalProblem: draft.summary?.description || payload.description || input || '',
        extractedFacts: [
          draft.summary?.service ? `Usługa: ${serviceLabel(draft.summary.service)}` : null,
          draft.summary?.location ? `Lokalizacja: ${draft.summary.location}` : null,
          draft.summary?.preferredTime ? `Termin: ${draft.summary.preferredTime}` : null,
          draft.summary?.budget ? `Budżet: ${draft.summary.budget}` : null
        ].filter(Boolean),
        handoffNote: draft.providerBrief?.customerSummary || payload.description || '',
        lastUpdatedAt: new Date().toISOString()
      }
    } : null;
    return {
      fromAI: true,
      aiBrief,
      attachments: mergedAttachments,
      preFilled: {
        description,
        serviceDetails,
        service: payload.service || analysisResult?.serviceCandidate?.code,
        location: payload.location || '',
        preferredTime: payload.preferredTime || analysisResult?.extracted?.timeWindow || '',
        urgency: payload.urgency || analysisResult?.urgency || 'standard',
        budget: budgetValue,
        attachments: mergedAttachments,
        diySteps: analysisResult?.diySteps,
        parts: analysisResult?.parts,
        aiBrief,
        orderMode: draft?.suggestOffersOnly ? 'offers_only' : 'standard',
        suggestOffersOnly: Boolean(draft?.suggestOffersOnly),
        serviceMeta: draft?.serviceMeta || null,
      },
      prefill: {
        description,
        service: payload.service || analysisResult?.serviceCandidate?.code,
        location: payload.location || '',
        preferredTime: payload.preferredTime || '',
        urgency: payload.urgency || analysisResult?.urgency || 'standard',
        attachments: mergedAttachments,
        aiBrief
      }
    };
  };

  const ask = async (overrideText = null) => {
    if (busy || isInitializing) return;
    const q = typeof overrideText === 'string' ? overrideText.trim() : input.trim();
    if (!q && attachedFiles.length === 0) return;
    
    const authHeaders = buildAiAuthHeaders();
    if (isProviderUser && !authHeaders.Authorization) {
      navigate("/login?next=" + encodeURIComponent("/concierge"));
      return;
    }
    
    const filesForMessage = attachedFiles;
    const imageUrls = filesForMessage.map(f => f.url);
    if (filesForMessage.length > 0) {
      const next = filesToOrderAttachments(filesForMessage);
      const seen = new Set(sessionAttachmentUrlsRef.current.map((f) => f.url));
      for (const att of next) {
        if (!seen.has(att.url)) {
          sessionAttachmentUrlsRef.current.push(att);
          seen.add(att.url);
        }
      }
    }
    
    setMsgs((m) => [...m, { 
      role: "user", 
      text: q || (filesForMessage.length > 0 ? `Przesłano ${filesForMessage.length} plik(ów) do analizy` : ''),
      files: filesForMessage.length > 0 ? filesForMessage : undefined
    }]);
    if (filesForMessage.length > 0) {
      setMsgs((m) => [...m, {
        role: 'assistant',
        text: 'Analizuję załączone zdjęcie. To może potrwać chwilę, bo najpierw odczytuję obraz, a potem dopasowuję odpowiedź krok po kroku.',
        transient: true
      }]);
    }
    setBusy(true);
    
    try {
      const conversationHistory = msgs
        .filter(m => m.role === 'user' || m.role === 'assistant')
        .map(m => ({
          role: m.role,
          content: m.role === 'assistant' ? sanitizeHistoryContent(m.text || '') : (m.text || '')
        }))
        .slice(-10);

      let activeLocation = deviceLocation;
      if (wantsDeviceLocation(q)) {
        const fresh = await refreshDeviceLocation();
        if (fresh) activeLocation = fresh;
      }

      const userContextLocation = activeLocation
        ? {
            text: activeLocation.text,
            lat: activeLocation.lat,
            lng: activeLocation.lng,
          }
        : user?.location?.text
          ? {
              text: user.location.text,
              lat: user.location.lat,
              lng: user.location.lng,
            }
          : null;

      const locationNote = userContextLocation?.text
        ? `\n\n[Moja lokalizacja: ${userContextLocation.text}]`
        : "";
      const requestMessages = [
        ...conversationHistory,
        {
          role: 'user',
          content: (q || (attachedFiles.length > 0 ? `Przesłano ${attachedFiles.length} plik(ów) do analizy` : '')) + locationNote
        }
      ];

      // Tryb firmy: użyj Asystenta AI dla firmy (ten sam co w Panelu firmy)
      if (companyId) {
        const data = await companyAiChat(companyId, q || (attachedFiles.length > 0 ? `Przesłano ${attachedFiles.length} plik(ów)` : ''), conversationHistory);
        const replyText = data.response || 'Brak odpowiedzi.';
        setMsgs((m) => [...m.filter((msg) => !msg.transient), {
          role: 'assistant',
          text: replyText,
          actionCard: data.actionCard || null
        }]);
        setBusy(false);
        setInput('');
        setAttachedFiles([]);
        return;
      }

      // Tryb klienta: Concierge V2 lub V1
      const USE_V2 = import.meta.env.VITE_USE_AI_V2 !== 'false';
      
      let endpoint, requestBody;
      
      let sessionId = null;
      try {
        sessionId = localStorage.getItem('ai_concierge_session_id');
        if (!sessionId) {
          sessionId = `session_${Date.now()}_${Math.random().toString(36).slice(2)}`;
          localStorage.setItem('ai_concierge_session_id', sessionId);
        }
      } catch (e) {
        sessionId = `session_${Date.now()}`;
      }
      
      if (USE_V2) {
        endpoint = apiUrl('/api/ai/concierge/v2');
        requestBody = {
          messages: requestMessages,
          sessionId,
          chosenPath: chosenPath || getStoredChosenPath() || undefined,
          userContext: userContextLocation ? { location: userContextLocation } : {},
          imageUrls: imageUrls
        };
      } else {
        endpoint = apiUrl('/api/ai/concierge/analyze');
        requestBody = {
          description: q || 'Analizuj przesłane pliki i zaproponuj rozwiązanie',
          imageUrls: imageUrls,
          conversationHistory: conversationHistory
        };
      }
      
      let res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify(requestBody),
      });

      let usedV1Fallback = false;
      if (!res.ok && USE_V2 && res.status === 404) {
        const fallbackEndpoint = apiUrl('/api/ai/concierge/analyze');
        const lastUserContent =
          requestMessages.filter((m) => m.role === 'user').pop()?.content ||
          q ||
          'Opisz problem';
        console.warn('Asystent AI: v2 niedostępny (404), fallback do analyze');
        res = await fetch(fallbackEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
          },
          body: JSON.stringify({
            description: lastUserContent,
            imageUrls,
            conversationHistory,
            locationText: userContextLocation?.text,
            lat: userContextLocation?.lat,
            lon: userContextLocation?.lng,
          }),
        });
        endpoint = fallbackEndpoint;
        usedV1Fallback = true;
      }
      
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        console.error('Asystent AI HTTP', res.status, endpoint, errorData);
        if (
          errorData.code === 'GUEST_AI_LIMIT_EXCEEDED' ||
          errorData.requiresAuth
        ) {
          if (errorData.usage) setGuestUsage(errorData.usage);
          setShowGuestSignupModal(true);
          setMsgs((m) => [
            ...m.filter((msg) => !msg.transient),
            {
              role: 'assistant',
              text:
                errorData.message ||
                'Wykorzystałeś darmowe zapytania. Załóż konto, aby kontynuować rozmowę.',
            },
          ]);
          return;
        }
        throw new Error(
          errorData.message ||
            (res.status === 404
              ? 'Usługa AI jest chwilowo niedostępna. Odśwież stronę za chwilę.'
              : 'Błąd podczas analizy')
        );
      }
      
      const data = await res.json();
      if (data.guestUsage) setGuestUsage(data.guestUsage);
      else if (isGuestMode) refreshGuestUsage();

      // Obsługa odpowiedzi V2 (nowy format)
      if (USE_V2 && !usedV1Fallback && (data.result || data.reply)) {
        const result = data.result || data;
        const agents = data.agents || {};
        
        // Zapisz sessionId i messageId dla feedbacku (jeśli dostępne)
        const sessionId = data.sessionId || `session_${Date.now()}`;
        const messageId = data.messageId || `msg_${Date.now()}`;
        
        // Zapisz sessionId w localStorage dla kolejnych requestów
        try {
          localStorage.setItem('ai_concierge_session_id', sessionId);
        } catch (e) {
          // Ignore localStorage errors
        }
        
        // Przygotuj analysisResult z danymi z agentów
        setAnalysisResult({
          ...data,
          serviceCandidate: result.detectedService ? {
            code: result.detectedService,
            name: serviceLabel(result.detectedService)
          } : null,
          urgency: result.urgency,
          nextStep: result.nextStep,
          uiPhase: result.uiPhase || data.uiPhase || 'clarify',
          conversationStep: result.conversationStep || data.conversationStep || null,
          conversationSummary: result.conversationSummary || data.conversationSummary || null,
          chosenPath: result.chosenPath || data.chosenPath || chosenPath || null,
          diySteps: agents.diy?.steps || [],
          safety: result.safety || agents.diagnostic?.safety || null,
          dangerFlags: result.safety?.flag ? [result.safety.reason] : [],
          pricing: agents.pricing || null, // Widełki cenowe
          diagnostic: agents.diagnostic || null, // Ocena ryzyka
          diagnosticFlow: result.diagnosticFlow || null,
          matching: agents.matching || null, // Wykonawcy
          orderDraft: agents.orderDraft || null // Draft zlecenia
        });
        
        const replyText = extractAIReply(result.reply || data.reply) || "Analizuję Twój problem...";
        const msgId = `msg_${Date.now()}`;
        const assistantBase = {
          id: msgId,
          role: "assistant",
          text: "",
          streaming: true,
          nextStep: result.nextStep,
          uiPhase: result.uiPhase || data.uiPhase || 'clarify',
          showCameraButton: true,
          agents,
          matching: agents.matching || null,
          pricing: agents.pricing || null,
          toolUsed: data.toolUsed || null,
          toolResult: data.toolResult || null,
          questions: result.questions || [],
          quickReplies:
            ['clarify', 'diagnose', 'providers'].includes(result.uiPhase || data.uiPhase)
              ? []
              : agents.orderDraft?.quickReplies || [],
          orderDraft: agents.orderDraft || null,
          diagnosticFlow: result.diagnosticFlow || null,
          sessionId,
          messageId,
          requestId: data.requestId,
          abVariants: data.abVariants || null,
        };

        if (result.chosenPath || data.chosenPath) {
          const path = result.chosenPath || data.chosenPath;
          setChosenPath(path);
          setStoredChosenPath(path);
        } else if (
          agents.matching?.topProviders?.length > 0 ||
          result.uiPhase === 'providers' ||
          result.nextStep === 'suggest_providers'
        ) {
          setChosenPath('providers');
          setStoredChosenPath('providers');
        }

        setMsgs((m) => [...m.filter((msg) => !msg.transient), {
          ...assistantBase,
          conversationStep: result.conversationStep || data.conversationStep || null,
          conversationSummary: result.conversationSummary || data.conversationSummary || null,
        }]);
        setCurrentSessionId(sessionId);

        await animateReplyText(replyText, (partial) => {
          setMsgs((prev) =>
            prev.map((msg) => (msg.id === msgId ? { ...msg, text: partial } : msg))
          );
        });

        setMsgs((prev) =>
          prev.map((msg) =>
            msg.id === msgId ? { ...msg, text: replyText, streaming: false } : msg
          )
        );
        
        // Jeśli są pytania, dodaj je jako sugestie
      } else if (usedV1Fallback || !USE_V2) {
        // Obsługa odpowiedzi V1 (stary format - backward compatibility)
        setAnalysisResult(data);
        
        const text = data?.serviceCandidate?.name || 
                    data?.diySteps?.[0]?.text || 
                    "Analizuję Twój problem... Mogę zaproponować rozwiązanie lub znaleźć wykonawcę.";
        setMsgs((m) => [...m.filter((msg) => !msg.transient), { role: "assistant", text, showCameraButton: true, sponsorAds: data?.sponsorAds }]);
      }
    } catch (error) {
      console.error('Asystent AI error:', error);
      setMsgs((m) => [...m.filter((msg) => !msg.transient), { 
        role: "assistant", 
        text: "Nie udało się teraz odpowiedzieć. Spróbuj ponownie lub opisz problem krócej." 
      }]);
    } finally {
      setBusy(false);
      setInput("");
      filesForMessage.forEach((file) => {
        if (file.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(file.previewUrl);
      });
      setAttachedFiles([]);
    }
  };

  const runServiceSearchPreview = async (query) => {
    const token = localStorage.getItem('token');
    if (!token || !query?.trim()) return;
    try {
      const res = await fetch(apiUrl('/api/ai/concierge/service-search'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ query, limit: 3 })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) return;
      setAnalysisResult((prev) => ({
        ...(prev || {}),
        serviceSearch: data,
        serviceCandidate: data.serviceCandidate
          ? {
              code: data.serviceCandidate.code,
              name: serviceLabel(data.serviceCandidate.code || data.serviceCandidate.name),
              description: data.serviceCandidate.description
            }
          : prev?.serviceCandidate || null,
        urgency: data.urgency || prev?.urgency,
        pricing: data.pricing || prev?.pricing || null,
        matching: data.matching || prev?.matching || null
      }));
    } catch (error) {
      console.warn('AI service search preview failed:', error?.message || error);
    }
  };

  const handleStartPrompt = (promptOrValue) => {
    const prompt = typeof promptOrValue === 'string' ? { value: promptOrValue } : promptOrValue;
    const value = prompt?.value || '';
    if (prompt?.action === 'provider_orders') {
      trackSearch(value, { source: 'provider_ai_start_prompt' }, 0);
      navigate('/provider-home');
      if (mode === 'modal' && onClose) onClose();
      return;
    }
    if (prompt?.action === 'provider_ai') {
      trackSearch(value, { source: 'provider_ai_start_prompt' }, 0);
      window.dispatchEvent(new CustomEvent('openProviderAi', { detail: { prefill: value } }));
      if (mode === 'modal' && onClose) onClose();
      return;
    }
    trackSearch(value, { source: 'concierge_start_prompt' }, 0);
    setInput(value);
    runServiceSearchPreview(value);
    ask(value);
  };

  const openProviderProfile = (provider) => {
    const providerId = provider.providerId || provider.id || provider._id;
    if (!providerId) return;
    trackProviderView(String(providerId), 'ai_recommendation');
    navigate(`/provider/${providerId}`);
    if (mode === 'modal' && onClose) onClose();
  };

  const createOrderForProvider = (provider) => {
    const providerId = provider.providerId || provider.id || provider._id;
    if (!providerId) return;
    const orderState = buildCreateOrderState(analysisResult?.orderDraft);
    trackOrderFormStart();
    if (providerId) trackProviderContact(String(providerId), 'ai_create_order_cta');
    navigate('/create-order', {
      state: {
        ...orderState,
        direct: true,
        discoveryEntryId: `ai:${providerId}:${Date.now()}`,
        preFilled: { ...orderState.preFilled, providerId, providerName: provider.name },
        matchMode: 'ai_provider_recommendation'
      }
    });
    if (mode === 'modal' && onClose) onClose();
  };

  const openProviderSearch = () => {
    const service = analysisResult?.matching?.service || analysisResult?.serviceCandidate?.code || '';
    const state = buildCreateOrderState();
    const params = new URLSearchParams({ view: 'map', source: 'ai' });
    if (service) params.set('service', service);
    const center = Number.isFinite(deviceLocation?.lat) && Number.isFinite(deviceLocation?.lng)
      ? { lat: deviceLocation.lat, lng: deviceLocation.lng } : null;
    const city = typeof state.preFilled?.location === 'string' ? state.preFilled.location.trim() : '';
    navigate('/home?' + params, { state: { marketplaceIntent: {
      service, description: state.preFilled?.description || input || seedQuery || '',
      ...(city && !city.includes(',') ? { city } : center ? { center } : city ? { city } : {}),
    } } });
    if (mode === 'modal' && onClose) onClose();
  };

  const askPriceForProvider = (provider) => {
    const service = serviceLabel(analysisResult?.matching?.service || analysisResult?.serviceCandidate?.code || 'tej usługi', 'tej usługi');
    const providerName = provider?.name ? ` u wykonawcy ${provider.name}` : '';
    handleStartPrompt(`Ile może kosztować ${service}${providerName}? Uwzględnij wariant basic, standard i PRO oraz co wpływa na cenę.`);
  };

  const handleDiagnosticHelped = (flow) => {
    setMsgs((m) => [...m, {
      role: 'assistant',
      text: flow?.successReply || 'Super, cieszę się że pomogło. Jeśli problem wróci, opisz objaw albo dodaj zdjęcie.'
    }]);
  };

  const handleDiagnosticFailed = (flow) => {
    const prompt = flow?.escalationPrompt || 'Nie pomogło. Problem nadal występuje. Przygotuj zlecenie i pokaż TOP wykonawców.';
    ask(prompt);
  };

  // Style w zależności od trybu
  const containerClass = mode === 'modal'
    ? 'fixed inset-0 z-[1300] flex min-h-0 w-full flex-col overflow-hidden md:items-center md:justify-center md:p-4'
    : mode === 'inline'
    ? 'w-full'
    : 'min-h-screen bg-gray-50';

  const cardClass = mode === 'modal'
    ? 'qs-ai-panel-in relative z-[61] flex h-full min-h-0 w-full max-w-none flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl md:h-[min(72dvh,640px)] md:max-h-[640px] md:max-w-[560px] md:rounded-2xl md:border md:border-gray-200'
    : mode === 'inline'
    ? 'w-full bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden flex flex-col h-[600px] relative z-50'
    : 'bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden flex flex-col h-[calc(100vh-8rem)] relative z-50';

  const wrapperClass = mode === 'page'
    ? "container mx-auto py-8 max-w-4xl"
    : "";
  const isProviderUser = user?.role === 'provider';
  const activeStartPrompts = isProviderUser ? PROVIDER_START_PROMPTS : CLIENT_START_PROMPTS;
  const startTitle = isProviderUser ? "Cześć, wykonawco!" : "Cześć!";
  const startSubtitle = isProviderUser
    ? "Pomogę wybrać najlepsze zlecenia, wycenić ofertę i napisać wiadomość do klienta."
    : "Najlepiej sprawdzam się, gdy szukasz fachowca, ceny albo nie wiesz, jak opisać problem.";
  const showStartSuggestions = !companyId && msgs.length <= 1 && !msgs.some((m) => m.role === 'user') && !analysisResult;
  const isDiagnosticActive = Boolean(analysisResult?.diagnosticFlow);
  const visibleMessages = showStartSuggestions
    ? msgs.filter((m, idx) => !(idx === 0 && m.role === 'assistant'))
    : msgs;
  const latestAssistant = [...visibleMessages].reverse().find((m) => m.role === 'assistant');
  const uiPhase =
    analysisResult?.uiPhase ||
    latestAssistant?.uiPhase ||
    (latestAssistant?.nextStep === 'offer_choices' ? 'choose_action' : 'clarify');

  const conversationStep =
    analysisResult?.conversationStep ||
    latestAssistant?.conversationStep ||
    null;
  const conversationSummary =
    analysisResult?.conversationSummary ||
    latestAssistant?.conversationSummary ||
    null;
  const headerStepLine = stepSubtitle(conversationStep);

  const showChoiceCard = uiPhase === 'choose_action' && !chosenPath;
  const showOrderCard = uiPhase === 'create_order';
  const showProvidersPanel = uiPhase === 'providers';
  const showPricingPanel = uiPhase === 'pricing';
  const showDiyPanel = uiPhase === 'diy';
  const showClarifyOnly = uiPhase === 'clarify' || uiPhase === 'diagnose';
  const compactChatMode = showClarifyOnly || showChoiceCard;
  const shouldShowHeavyAnalysis = showProvidersPanel || showPricingPanel || showDiyPanel;
  const showBottomPanels = !compactChatMode && shouldShowHeavyAnalysis;

  const choiceActions = [
    { label: 'Znajdź wykonawcę', value: 'Pokaż najlepiej dopasowanych wykonawców w mojej okolicy.' },
    { label: 'Utwórz zlecenie', value: 'Chcę utworzyć zlecenie na podstawie naszej rozmowy.' },
    { label: 'Sprawdź cenę', value: 'Ile może kosztować taka usługa? Pokaż orientacyjne widełki cenowe.' },
    { label: 'Spróbuję sam (DIY)', value: 'Pokaż bezpieczne kroki DIY, które mogę zrobić samodzielnie.' },
  ];

  const content = (
    <div className={`${cardClass} relative`} style={{ pointerEvents: 'auto' }}>
      {showGuestSignupModal && (
        <div className="absolute inset-0 z-[80] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900">Kontynuuj z kontem Helpfli</h3>
            <p className="mt-2 text-sm text-gray-600">
              Wykorzystałeś {guestUsage?.limit ?? 10} darmowych zapytań bez rejestracji.
              Załóż konto, aby dalej korzystać z AI i utworzyć zlecenie — otrzymasz{" "}
              {guestUsage?.registeredFreeLimit ?? 50} zapytań miesięcznie.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => navigate(guestSignupPath())}
                className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Załóż darmowe konto
              </button>
              <button
                type="button"
                onClick={() => navigate(`/login?next=${encodeURIComponent(window.location.pathname)}`)}
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Mam już konto — zaloguj się
              </button>
              <button
                type="button"
                onClick={() => setShowGuestSignupModal(false)}
                className="text-xs text-gray-500 hover:text-gray-700"
              >
                Zamknij
              </button>
            </div>
          </div>
        </div>
      )}
      <ConciergeHistoryPanel
        open={showHistory}
        onClose={() => setShowHistory(false)}
        sessions={sessionList}
        loading={sessionsLoading}
        currentSessionId={currentSessionId || (typeof localStorage !== 'undefined' ? localStorage.getItem('ai_concierge_session_id') : null)}
        onSelectSession={loadSession}
      />
      {/* Header - profesjonalny */}
      <div className={`sticky top-0 z-20 shrink-0 border-b border-gray-200 bg-gradient-to-r from-indigo-600 to-purple-600 flex items-center justify-between md:px-6 md:py-4 ${
        mode === 'modal' ? 'px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]' : 'px-4 py-3'
      }`}>
        <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
          <div className="w-9 h-9 md:w-10 md:h-10 shrink-0 rounded-full bg-white/20 flex items-center justify-center">
            <Sparkles className="w-[18px] h-[18px] md:w-5 md:h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-white text-base md:text-lg truncate">Asystent AI</div>
            <div className="text-[11px] md:text-xs text-white/80 truncate">{busy ? "Piszę odpowiedź…" : headerStepLine || (companyId ? "Asystent dla firmy" : "Asystent Helpfli")}</div>
            {isGuestMode && guestUsageView && (
              <div className="text-[10px] md:text-[11px] text-amber-100 mt-0.5">
                Darmowe zapytania: {guestUsageView.remaining}/{guestUsageView.limit}
                {guestUsageView.showWarning ? " — zostało mało, załóż konto" : ""}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {!companyId && !isGuestMode && (
            <button
              type="button"
              onClick={openHistory}
              disabled={busy}
              className="p-2 rounded-lg hover:bg-white/20 transition-colors disabled:opacity-50"
              title="Historia rozmów"
              aria-label="Historia rozmów"
            >
              <History className="w-5 h-5 text-white" />
            </button>
          )}
          {msgs.some((m) => m.role === "user") && (
            <button
              type="button"
              onClick={resetConversation}
              disabled={busy}
              className="p-2 rounded-lg hover:bg-white/20 transition-colors disabled:opacity-50"
              title="Nowa rozmowa"
              aria-label="Nowa rozmowa"
            >
              <RotateCcw className="w-5 h-5 text-white" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (attachBus) {
                setInternalOpen(false);
                closeAI();
              } else if (onClose) {
                onClose();
              }
            }}
            className="p-2.5 rounded-lg hover:bg-white/20 transition-colors qs-tap-target"
            aria-label="Zamknij asystenta AI"
          >
            <X className="w-5 h-5 text-white" />
          </button>
        </div>
      </div>

      {/* Messages area */}
      <div 
        className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-gray-50 min-h-0 md:px-6 md:py-4 md:space-y-4"
        style={{ backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 20px, rgba(0,0,0,.02) 20px, rgba(0,0,0,.02) 21px)' }}
      >
        {isInitializing ? (
          <div className="flex items-center justify-center h-full min-h-[180px] sm:min-h-[220px] md:min-h-[400px]">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-indigo-100 to-purple-100 flex items-center justify-center animate-pulse">
                <Sparkles className="w-8 h-8 text-indigo-600" />
              </div>
              <p className="text-sm text-gray-500">Inicjalizuję AI...</p>
            </div>
          </div>
        ) : msgs.length === 0 ? (
          <div className="flex items-center justify-center h-full min-h-[180px] sm:min-h-[220px] md:min-h-[400px]">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gradient-to-br from-indigo-100 to-purple-100 flex items-center justify-center">
                <Sparkles className="w-8 h-8 text-indigo-600" />
              </div>
              <p className="text-lg font-medium text-gray-700 mb-1">Witaj w Asystencie AI!</p>
              <p className="text-sm text-gray-500">{companyId ? 'Zadaj pytanie o zespół, zlecenia lub ustawienia firmy' : 'Opisz swój problem, a pomogę znaleźć rozwiązanie'}</p>
            </div>
          </div>
        ) : (
          <>
            {showStartSuggestions && (
              <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm md:p-4">
                <div className="mb-3 md:mb-4">
                  <div className="text-lg font-semibold leading-tight text-slate-900 md:text-2xl">
                    <span className="text-orange-600">{startTitle}</span>
                    <br />
                    jak mogę Ci pomóc?
                  </div>
                  <p className="mt-2 text-sm font-semibold text-slate-800 md:mt-3 md:text-sm">
                    {startSubtitle}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 md:gap-2">
                  {activeStartPrompts.map((prompt) => (
                    <button
                      key={prompt.label}
                      type="button"
                      onClick={() => handleStartPrompt(prompt)}
                      disabled={busy}
                      className={`rounded-full border px-2.5 py-1.5 text-xs font-medium transition-colors md:px-3 md:text-sm ${
                        prompt.tone === 'pro'
                          ? 'border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100'
                          : prompt.tone === 'urgent'
                            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      {prompt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {visibleMessages.map((m, i) => (
              <div key={i} className="w-full">
                {m.role === "user" ? (
                  <>
                    <ChatBubble role="user" text={m.text} ts={m.createdAt || Date.now()} />
                    {m.files && m.files.length > 0 && (
                      <div className="mt-2 flex justify-end">
                        <div className="space-y-2 max-w-[80%]">
                          {m.files.map((file, idx) => (
                            <div key={idx} className="flex items-center gap-2 text-xs bg-indigo-50 border border-indigo-200 rounded-lg px-2 py-2 shadow-sm">
                              {file.type === 'image' ? (
                                <img
                                  src={filePreviewUrl(file)}
                                  alt={file.originalName || file.filename || 'Załączone zdjęcie'}
                                  className="h-12 w-12 rounded-md object-cover bg-white border border-indigo-100"
                                />
                              ) : (
                                <div className="h-12 w-12 rounded-md bg-white border border-indigo-100 flex items-center justify-center">
                                  <Video className="w-5 h-5 text-indigo-600" />
                                </div>
                              )}
                              <span className="truncate text-gray-700 max-w-[170px]">{file.originalName || file.filename || 'Załącznik'}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="w-full">
                    <ChatBubble
                      role="assistant"
                      text={m.streaming ? m.text || " " : m.text}
                      ts={m.createdAt || Date.now()}
                      rich={!m.streaming}
                    />
                    {!m.streaming &&
                      (m.matching?.topProviders?.length > 0 ||
                        (latestAssistant === m &&
                          showProvidersPanel &&
                          analysisResult?.matching?.topProviders?.length > 0)) && (
                      <ProviderMiniCards
                        providers={
                          m.matching?.topProviders?.length > 0
                            ? m.matching.topProviders
                            : analysisResult.matching.topProviders
                        }
                        onSelect={openProviderProfile}
                        onCreateOrder={createOrderForProvider}
                      />
                    )}
                    {/* Lista zleceń z narzędzia listMyOrders – linki do szczegółów */}
                    {m.toolResult?.orders && m.toolResult.orders.length > 0 && (
                      <div className="mt-3 ml-12 rounded-xl border border-indigo-200 bg-indigo-50/80 p-3 max-w-md">
                        <div className="text-xs font-semibold text-indigo-800 mb-2">Twoje zlecenia</div>
                        <ul className="space-y-2">
                          {m.toolResult.orders.slice(0, 10).map((order) => (
                            <li key={order.id}>
                              <a
                                href={order.link?.startsWith('http') ? order.link : (order.link || `/orders/${order.id}`)}
                                onClick={(e) => {
                                  if (!order.link?.startsWith('http')) {
                                    e.preventDefault();
                                    navigate(order.link || `/orders/${order.id}`);
                                  }
                                }}
                                className="block text-sm text-indigo-700 hover:text-indigo-900 hover:underline"
                              >
                                {order.description || order.service || `Zlecenie ${order.id}`} – <span className="font-medium">{order.status}</span>
                              </a>
                            </li>
                          ))}
                        </ul>
                        {m.toolResult.summary && (
                          <p className="text-xs text-indigo-600 mt-2">{m.toolResult.summary}</p>
                        )}
                      </div>
                    )}
                    {/* Karta akcji Asystenta dla firmy (np. „Zobacz zlecenia firmy”) */}
                    {m.actionCard && (
                      <div className="mt-2 ml-12">
                        <button
                          type="button"
                          onClick={() => navigate(m.actionCard.path)}
                          className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
                        >
                          → {m.actionCard.label}
                        </button>
                      </div>
                    )}
                    {/* Przyciski feedback (👍👎) */}
                    {m.messageId && (
                      <div className="mt-2 ml-12 flex gap-2">
                        <button
                          onClick={async (e) => {
                            try {
                              const token = localStorage.getItem('token');
                              const feedbackRes = await fetch(apiUrl('/api/ai/feedback'), {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json',
                                  'Authorization': `Bearer ${token}`
                                },
                                body: JSON.stringify({
                                  sessionId: m.sessionId,
                                  messageId: m.messageId,
                                  agent: 'concierge',
                                  quickFeedback: 'positive',
                                  wasHelpful: true,
                                  metadata: { abVariants: m.abVariants || null }
                                })
                              });
                              if (feedbackRes.ok) {
                                const btn = e.target;
                                btn.textContent = '✓ Dziękujemy!';
                                btn.disabled = true;
                              }
                            } catch (err) {
                              console.error('Feedback error:', err);
                            }
                          }}
                          className="px-3 py-1 text-xs bg-green-100 hover:bg-green-200 text-green-700 rounded-lg transition-colors"
                          title="Ta odpowiedź była pomocna"
                        >
                          👍
                        </button>
                        <button
                          onClick={async (e) => {
                            try {
                              const token = localStorage.getItem('token');
                              const feedbackRes = await fetch(apiUrl('/api/ai/feedback'), {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json',
                                  'Authorization': `Bearer ${token}`
                                },
                                body: JSON.stringify({
                                  sessionId: m.sessionId,
                                  messageId: m.messageId,
                                  agent: 'concierge',
                                  quickFeedback: 'negative',
                                  wasHelpful: false,
                                  metadata: { abVariants: m.abVariants || null }
                                })
                              });
                              if (feedbackRes.ok) {
                                const btn = e.target;
                                btn.textContent = '✓ Dziękujemy!';
                                btn.disabled = true;
                              }
                            } catch (err) {
                              console.error('Feedback error:', err);
                            }
                          }}
                          className="px-3 py-1 text-xs bg-red-100 hover:bg-red-200 text-red-700 rounded-lg transition-colors"
                          title="Ta odpowiedź nie była pomocna"
                        >
                          👎
                        </button>
                      </div>
                    )}
                                        {latestAssistant === m && showClarifyOnly && (analysisResult?.diagnostic?.risk === 'high' || analysisResult?.safety?.level === 'critical') && (
                      <ConciergeSafetyHint
                        message={
                          analysisResult.diagnostic?.immediateActions?.[0] ||
                          analysisResult.safety?.reason ||
                          'Przy zalaniu wyłącz prąd w zalanym obszarze i ogranicz wyciek wody.'
                        }
                      />
                    )}
                    {m.diagnosticFlow && (
                      <div className="mt-2 ml-11 max-w-lg">
                        <ConciergeDiagnosticHint
                          flow={m.diagnosticFlow}
                          onHelped={() => handleDiagnosticHelped(m.diagnosticFlow)}
                          onFailed={() => handleDiagnosticFailed(m.diagnosticFlow)}
                        />
                      </div>
                    )}
                    {latestAssistant === m && showChoiceCard && !m.diagnosticFlow && (
                      <ConciergeChoiceChips
                        actions={choiceActions}
                        conversationSummary={conversationSummary}
                        onSelect={(action) => {
                          const path = pathFromChoiceLabel(action.label);
                          if (path) {
                            setChosenPath(path);
                            setStoredChosenPath(path);
                          }
                          ask(action.value);
                        }}
                      />
                    )}
                    {latestAssistant === m && showOrderCard && m.orderDraft && !m.diagnosticFlow && (
                      <ConciergeOrderSnippet
                        orderDraft={m.orderDraft}
                        onOpenForm={() => {
                          navigate('/create-order', { state: buildCreateOrderState(m.orderDraft) });
                          if (mode === 'modal' && onClose) onClose();
                        }}
                      />
                    )}
                    {latestAssistant === m && !m.diagnosticFlow && !showChoiceCard && !showOrderCard && (
                      (showClarifyOnly
                        ? (m.questions || []).slice(0, 1)
                        : [...(m.quickReplies || []), ...(m.questions || [])].slice(0, 2)
                      ).length > 0
                    ) && (
                      <div className="mt-1.5 ml-11 flex flex-wrap gap-1.5">
                        {(showClarifyOnly
                          ? (m.questions || []).slice(0, 1).map((question) => ({ label: question, value: question }))
                          : [...(m.quickReplies || []), ...(m.questions || []).map((question) => ({ label: question, value: question }))]
                        ).slice(0, showClarifyOnly ? 1 : 2).map((reply, idx) => (
                          <button
                            key={`${reply.label}-${idx}`}
                            type="button"
                            onClick={() => {
                              const val = reply.value || reply.label;
                              if (val) ask(val);
                            }}
                            className="px-2.5 py-1 text-[11px] rounded-full border border-slate-200 bg-white/90 text-slate-700 shadow-sm hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 transition-colors"
                          >
                            {reply.label}
                          </button>
                        ))}
                      </div>
                    )}
                    
                    {/* Stare przyciski nextStep — wyłączone (używamy uiPhase) */}
                    {false && latestAssistant === m && m.nextStep && !m.diagnosticFlow && (
                      <div className="mt-3 ml-12 flex flex-wrap gap-2">
                        {m.nextStep === 'suggest_diy' && (
                          <button
                            onClick={() => {
                              setInput('Pokaż mi bezpieczne kroki po kolei i zapytaj, czy pomogło.');
                            }}
                            className="px-4 py-2.5 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-xl hover:from-green-600 hover:to-emerald-600 transition-all font-medium text-sm flex items-center gap-2 shadow-md hover:shadow-lg"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>Pokaż kroki po kolei</span>
                          </button>
                        )}
                        
                        {m.nextStep === 'suggest_providers' && (
                          <button
                            onClick={() => {
                              if (onCreateOrder && analysisResult?.serviceCandidate) {
                                onCreateOrder({
                                  description: input || 'Problem wykryty przez Asystenta AI',
                                  service: analysisResult.serviceCandidate.code,
                                  urgency: analysisResult.urgency || 'normal'
                                });
                              } else {
                                navigate('/create-order', { state: buildCreateOrderState(m.orderDraft) });
                              }
                              if (mode === 'modal' && onClose) onClose();
                            }}
                            className="px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-xl hover:from-indigo-600 hover:to-purple-600 transition-all font-medium text-sm flex items-center gap-2 shadow-md hover:shadow-lg"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>Znajdź wykonawcę</span>
                          </button>
                        )}
                        
                        {m.nextStep === 'show_pricing' && (
                          <button
                            onClick={() => navigate('/create-order', { state: buildCreateOrderState(m.orderDraft) })}
                            className="px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-xl hover:from-indigo-600 hover:to-purple-600 transition-all font-medium text-sm flex items-center gap-2 shadow-md hover:shadow-lg"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>Utwórz zlecenie z tą wyceną</span>
                          </button>
                        )}
                        
                        {m.nextStep === 'create_order' && (
                          <button
                            onClick={() => {
                              if (onCreateOrder && analysisResult?.serviceCandidate) {
                                onCreateOrder({
                                  description: input || 'Problem wykryty przez Asystenta AI',
                                  service: analysisResult.serviceCandidate.code,
                                  urgency: analysisResult.urgency || 'normal',
                                  diySteps: analysisResult.diySteps,
                                  parts: analysisResult.parts
                                });
                              } else {
                                navigate('/create-order', { state: buildCreateOrderState(m.orderDraft) });
                              }
                              if (mode === 'modal' && onClose) onClose();
                            }}
                            className="px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-xl hover:from-indigo-600 hover:to-purple-600 transition-all font-medium text-sm flex items-center gap-2 shadow-md hover:shadow-lg"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>Utwórz zlecenie</span>
                          </button>
                        )}
                        
                        {m.showCameraButton && (
                          <button
                            onClick={() => setShowLiveCamera(true)}
                            className="px-4 py-2.5 bg-gradient-to-r from-gray-500 to-gray-600 text-white rounded-xl hover:from-gray-600 hover:to-gray-700 transition-all font-medium text-sm flex items-center gap-2 shadow-md hover:shadow-lg"
                          >
                            <Video className="w-4 h-4" />
                            <span>Otwórz kamerę AI</span>
                          </button>
                        )}
                      </div>
                    )}
                    
                    {/* Fallback dla V1 (bez nextStep) */}
                    {!m.nextStep && !m.diagnosticFlow && m.showCameraButton && (
                      <div className="mt-3 ml-12 flex flex-wrap gap-2">
                        <button
                          onClick={() => setShowLiveCamera(true)}
                          className="px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-xl hover:from-indigo-600 hover:to-purple-600 transition-all font-medium text-sm flex items-center gap-2 shadow-md hover:shadow-lg"
                        >
                          <Video className="w-4 h-4" />
                          <span>Otwórz kamerę AI</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
            
            {!showProvidersPanel && msgs.some(m => m.role === 'user') && !busy && <div className="mt-3 rounded-xl border bg-slate-50 p-3"><p className="text-xs text-slate-600">Nie musisz kończyć rozmowy, żeby samodzielnie sprawdzić wykonawców.</p><button type="button" onClick={openProviderSearch} className="mt-2 min-h-[44px] rounded-lg border bg-white px-3 text-sm text-indigo-700">Pokaż mapę i wszystkie źródła</button></div>}
            {/* Wyświetlanie wyników analizy */}
            {analysisResult && showBottomPanels && (
              <div className="mt-4 space-y-3">
                {showProvidersPanel && <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
                  <p className="text-xs text-slate-600">Karty w rozmowie to profile Helpfli. Na dotychczasowej mapie i liście możesz też sprawdzić wyraźnie oznaczone firmy zewnętrzne — kontakt z nimi ustalasz bezpośrednio.</p>
                  <button type="button" onClick={openProviderSearch} className="mt-2 min-h-[44px] rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white">Pokaż mapę i wszystkie źródła</button>
                </div>}
                {false && (
                  <div className="rounded-xl border border-indigo-200 bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                          Następny krok AI
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          {analysisResult.nextStep === 'show_pricing'
                            ? 'Masz orientacyjną wycenę. Najlepiej przygotować zlecenie albo doprecyzować zakres.'
                            : analysisResult.nextStep === 'suggest_providers'
                              ? 'AI znalazło kierunek usługi. Teraz najlepiej pokazać wykonawców.'
                              : analysisResult.nextStep === 'create_order'
                                ? 'Dane są gotowe do sprawdzenia i utworzenia zlecenia.'
                                : 'AI wybrało kolejny najlepszy krok.'}
                        </div>
                        <div className="mt-1 text-xs text-slate-600">
                          Pokazuję tylko najważniejszą akcję, żeby nie mieszać kilku ścieżek naraz.
                        </div>
                      </div>
                      {analysisResult.serviceCandidate && (
                        <div className="shrink-0 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                          {serviceLabel(analysisResult.serviceCandidate.code || analysisResult.serviceCandidate.name, 'Usługa')}
                        </div>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {analysisResult.nextStep === 'suggest_providers' ? (
                        <button
                          type="button"
                          onClick={openProviderSearch}
                          className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                        >
                          Pokaż wykonawców
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate('/create-order', { state: buildCreateOrderState(analysisResult.orderDraft) })}
                          className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                        >
                          {analysisResult.nextStep === 'show_pricing' ? 'Utwórz zlecenie z wyceną' : 'Sprawdź i utwórz zlecenie'}
                        </button>
                      )}
                      {analysisResult.nextStep !== 'show_pricing' && (
                        <button
                          type="button"
                          onClick={() => handleStartPrompt(`Zapytaj o cenę dla usługi ${serviceLabel(analysisResult.matching?.service || analysisResult.serviceCandidate?.code || 'wybranej usługi')}. Pokaż krótkie widełki.`)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Najpierw sprawdź cenę
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {/* Helpfli poleca: DIY / wezwij fachowca */}
                {analysisResult.recommendation && (showProvidersPanel || showDiyPanel) && showBottomPanels && (
                  <div className={`rounded-xl border p-4 ${
                    analysisResult.recommendation.type === 'provider'
                      ? 'bg-amber-50 border-amber-200'
                      : 'bg-emerald-50 border-emerald-200'
                  }`}>
                    <div className="font-semibold flex items-center gap-2">
                      <Sparkles className="w-4 h-4" />
                      {analysisResult.recommendation.type === 'provider'
                        ? 'Helpfli poleca: wezwij fachowca'
                        : 'Helpfli poleca: DIY'}
                    </div>
                    <p className="text-sm mt-1 opacity-90">
                      {analysisResult.recommendation.reason}
                    </p>
                  </div>
                )}
                {/* Sugerowana usługa */}
                {false && analysisResult.serviceCandidate && (
                  <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4">
                    <p className="text-xs text-indigo-600 font-medium mb-1">Sugerowana usługa</p>
                    <p className="font-semibold text-indigo-900">{serviceLabel(analysisResult.serviceCandidate.name)}</p>
                    {analysisResult.serviceCandidate.description && (
                      <p className="text-sm text-indigo-700 mt-1">{analysisResult.serviceCandidate.description}</p>
                    )}
                  </div>
                )}

                {showProvidersPanel && analysisResult.matching?.topProviders?.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">AI wyszukiwarka usług</div>
                        <div className="text-base font-semibold text-slate-900">
                          {serviceLabel(analysisResult.matching?.service || analysisResult.serviceCandidate?.code || analysisResult.serviceCandidate?.name, 'Dopasowana usługa')}
                        </div>
                      </div>
                      {analysisResult.matching?.topProviders?.length > 0 && (
                        <div className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                          TOP {Math.min(3, analysisResult.matching.topProviders.length)} providerów
                        </div>
                      )}
                    </div>
                    <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-3">
                      <div className="rounded-lg bg-slate-50 p-2">
                        <div className="font-semibold text-slate-900">Kategoria</div>
                        <div>{serviceLabel(analysisResult.matching?.service || analysisResult.serviceCandidate?.code || analysisResult.serviceCandidate?.name, 'Do ustalenia')}</div>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2">
                        <div className="font-semibold text-slate-900">Budżet</div>
                        <div>
                          {analysisResult.pricing?.ranges?.standard
                            ? `${analysisResult.pricing.ranges.standard.min}-${analysisResult.pricing.ranges.standard.max} PLN`
                            : analysisResult.orderDraft?.summary?.budget || 'Do oszacowania'}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2">
                        <div className="font-semibold text-slate-900">Rekomendacje</div>
                        <div>
                          {analysisResult.matching?.topProviders?.length
                            ? `${analysisResult.matching.topProviders.length} dopasowanych`
                            : 'AI może znaleźć wykonawców'}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={openProviderSearch}
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        Pokaż wykonawców
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/create-order', { state: buildCreateOrderState(analysisResult.orderDraft) })}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        Utwórz zlecenie
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartPrompt(`Zapytaj o cenę dla usługi ${serviceLabel(analysisResult.matching?.service || analysisResult.serviceCandidate?.code || 'wybranej usługi')}. Pokaż widełki basic, standard i PRO.`)}
                        className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        Zapytaj o cenę
                      </button>
                    </div>
                  </div>
                )}
                
                {/* DIY Steps - z agenta DIY */}
                {analysisResult.diySteps && analysisResult.diySteps.length > 0 && showDiyPanel && (
                  <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm" data-diy-section>
                    <div className="font-semibold text-foreground mb-3 flex items-center gap-2">
                      🔧 Kroki do wykonania
                      {analysisResult.diy && (
                        <span className="text-xs font-normal text-gray-500">
                          ({analysisResult.diy.difficulty} • ~{analysisResult.diy.estimatedTimeMinutes} min)
                        </span>
                      )}
                    </div>
                    <ul className="space-y-2">
                      {analysisResult.diySteps.map((step, idx) => (
                        <li key={idx} className="flex gap-3 items-start">
                          <input
                            type="checkbox"
                            className="mt-1 w-4 h-4 text-primary border-gray-300 rounded focus:ring-primary"
                            readOnly
                          />
                          <span className="flex-1 leading-relaxed text-foreground">{step.text || step}</span>
                        </li>
                      ))}
                    </ul>
                    {analysisResult.diy?.tools && analysisResult.diy.tools.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-200">
                        <div className="text-xs font-medium text-gray-600 mb-1">🛠️ Potrzebne narzędzia:</div>
                        <div className="text-xs text-gray-600">{analysisResult.diy.tools.join(', ')}</div>
                      </div>
                    )}
                    {analysisResult.diy?.stopConditions && analysisResult.diy.stopConditions.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-red-200 bg-red-50 rounded-lg p-3">
                        <div className="text-xs font-medium text-red-800 mb-1">⚠️ Kiedy przerwać:</div>
                        <ul className="text-xs text-red-700 space-y-1">
                          {analysisResult.diy.stopConditions.map((condition, idx) => (
                            <li key={idx}>• {condition}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
                
                {/* Pricing - Widełki cenowe z agenta */}
                {analysisResult.pricing?.ranges && showPricingPanel && (
                  <div className="bg-gradient-to-r from-yellow-50 to-orange-50 border border-yellow-200 rounded-xl p-4">
                    <div className="font-semibold text-gray-800 mb-3">💰 Widełki cenowe</div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {['basic', 'standard', 'pro'].map(level => {
                        const range = analysisResult.pricing.ranges[level];
                        if (!range) return null;
                        return (
                          <div key={level} className="bg-white rounded-lg p-3 border border-yellow-200">
                            <div className="text-xs font-medium text-gray-600 mb-1 uppercase">{level}</div>
                            <div className="text-lg font-bold text-gray-900">{range.min}-{range.max} PLN</div>
                            <ul className="text-xs text-gray-600 mt-2 space-y-1">
                              {range.whatYouGet?.map((item, i) => (
                                <li key={i}>• {item}</li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                    {analysisResult.pricing.expressFee && (
                      <div className="mt-3 text-sm text-gray-700">
                        <strong>Dopłata ekspresowa:</strong> {analysisResult.pricing.expressFee.min}-{analysisResult.pricing.expressFee.max} PLN ({analysisResult.pricing.expressFee.note})
                      </div>
                    )}
                    {analysisResult.pricing.priceDrivers && analysisResult.pricing.priceDrivers.length > 0 && (
                      <div className="mt-3 text-xs text-gray-600">
                        <strong>Czynniki wpływające na cenę:</strong> {analysisResult.pricing.priceDrivers.slice(0, 4).join(', ')}
                      </div>
                    )}
                  </div>
                )}
                
                {/* Matching - Wykonawcy z agenta */}
                {analysisResult.matching?.topProviders && analysisResult.matching.topProviders.length > 0 && showProvidersPanel && (
                  <div className="bg-white border border-indigo-200 rounded-xl p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-indigo-900">Polecani wykonawcy AI</div>
                        <div className="text-xs text-indigo-700">Ranking: dopasowanie, opinie, odległość, dostępność i PRO</div>
                      </div>
                      <button
                        type="button"
                        onClick={openProviderSearch}
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        Pokaż więcej
                      </button>
                    </div>
                    <div className="space-y-3">
                      {analysisResult.matching.topProviders.slice(0, 3).map((provider, idx) => {
                        const plan = providerPlanMeta(provider);
                        const trustReasons = providerTrustReasons(provider);
                        return (
                          <div key={idx} className={`border rounded-lg p-3 transition-colors ${
                            plan?.label === 'PRO'
                              ? 'border-purple-200 bg-purple-50/40 hover:bg-purple-50'
                              : 'border-gray-200 hover:bg-gray-50'
                          }`}>
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <div className="font-medium text-gray-900">{provider.name}</div>
                                  {plan && (
                                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${plan.className}`}>
                                      {plan.label}
                                    </span>
                                  )}
                                  {provider.isAvailable && (
                                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-100">
                                      Dostępny
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-gray-600 mt-1">
                                  {provider.rating > 0 && `Ocena ${provider.rating.toFixed(1)} • `}
                                  {provider.distanceKm > 0 && `${provider.distanceKm.toFixed(1)} km • `}
                                  {provider.completedOrders > 0 && `${provider.completedOrders} realizacji • `}
                                  Poziom: {provider.level || 'standard'}
                                </div>
                              </div>
                              {provider.matchScore != null && (
                                <div className={`ml-3 rounded-xl px-2.5 py-1 text-center text-xs font-bold ${
                                  provider.matchScore >= 90
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : provider.matchScore >= 80
                                      ? 'bg-indigo-100 text-indigo-700'
                                      : 'bg-slate-100 text-slate-700'
                                }`}>
                                  <div className="text-sm">{provider.matchScore}%</div>
                                  <div className="text-[10px] font-semibold uppercase">match</div>
                                </div>
                              )}
                            </div>
                            {provider.matchLabel && (
                              <div className="text-xs font-semibold text-indigo-800">
                                {provider.matchLabel}
                              </div>
                            )}
                            {provider.matchReasons?.length > 0 && (
                              <ul className="mt-2 space-y-1 text-xs text-slate-700">
                                {provider.matchReasons.slice(0, 3).map((reason, reasonIdx) => (
                                  <li key={reasonIdx} className="flex gap-2">
                                    <span className="text-indigo-500">•</span>
                                    <span>{reason}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                            {trustReasons.length > 0 && (
                              <div className="mt-2 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-2 text-[11px] text-slate-700">
                                <span className="font-semibold text-slate-900">Dlaczego AI poleca:</span> {trustReasons.slice(0, 3).join(' • ')}
                              </div>
                            )}
                            {provider.matchHighlights?.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {provider.matchHighlights.slice(0, 3).map((item, hIdx) => (
                                  <span key={`${item.type}-${hIdx}`} className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                                    {item.label}: {item.detail}
                                  </span>
                                ))}
                              </div>
                            )}
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => openProviderProfile(provider)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                Zobacz profil
                              </button>
                              <button
                                type="button"
                                onClick={() => createOrderForProvider(provider)}
                                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                              >
                                Utwórz zlecenie dla niego
                              </button>
                              <button
                                type="button"
                                onClick={() => askPriceForProvider(provider)}
                                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                              >
                                Zapytaj o cenę
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {analysisResult.matching.topProviders.length > 3 && (
                      <div className="mt-3 text-xs text-gray-500 text-center">
                        + {analysisResult.matching.topProviders.length - 3} więcej wykonawców
                      </div>
                    )}
                  </div>
                )}

                {/* Reklamy / Polecane sklepy i usługi */}
                {analysisResult.sponsorAds && analysisResult.sponsorAds.length > 0 && showBottomPanels && (
                  <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-sm">
                    <div className="font-semibold text-amber-900 mb-3 flex items-center gap-2">
                      <span>🏪</span> Polecane dla Ciebie
                    </div>
                    <div className="space-y-3">
                      {analysisResult.sponsorAds.map((ad) => (
                        <a
                          key={ad.id}
                          href={ad.link || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex gap-3 p-3 rounded-lg border border-amber-100 bg-amber-50/50 hover:bg-amber-100/70 transition-colors text-left"
                        >
                          {ad.imageUrl && (
                            <div className="flex-shrink-0 w-14 h-14 rounded-lg overflow-hidden bg-white border border-amber-200">
                              <img src={ad.imageUrl.startsWith('http') ? ad.imageUrl : apiUrl(ad.imageUrl)} alt={ad.title} className="w-full h-full object-cover" />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-gray-900 truncate">{ad.title}</div>
                            {ad.description && <div className="text-xs text-gray-600 mt-0.5 line-clamp-2">{ad.description}</div>}
                            <span className="inline-block mt-2 text-xs font-medium text-amber-700">{ad.ctaText || 'Zobacz ofertę'}</span>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                
                {/* Diagnostic - Ocena ryzyka */}
                {analysisResult.diagnostic && showBottomPanels && (
                  <div className={`border rounded-xl p-4 ${
                    analysisResult.diagnostic.risk === 'high' 
                      ? 'bg-red-50 border-red-200' 
                      : analysisResult.diagnostic.risk === 'medium'
                      ? 'bg-yellow-50 border-yellow-200'
                      : 'bg-blue-50 border-blue-200'
                  }`}>
                    <div className="font-semibold mb-2">
                      {analysisResult.diagnostic.risk === 'high' ? '⚠️ Wysokie ryzyko' : 
                       analysisResult.diagnostic.risk === 'medium' ? '⚡ Średnie ryzyko' : 
                       '✅ Niskie ryzyko'}
                    </div>
                    {analysisResult.diagnostic.immediateActions && analysisResult.diagnostic.immediateActions.length > 0 && (
                      <div className="mt-2">
                        <div className="text-xs font-medium mb-1">Działania natychmiastowe:</div>
                        <ul className="text-xs space-y-1">
                          {analysisResult.diagnostic.immediateActions.map((action, idx) => (
                            <li key={idx}>• {action}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {analysisResult.diagnostic.rationale && analysisResult.diagnostic.rationale.length > 0 && (
                      <div className="mt-2 text-xs">
                        <strong>Powód:</strong> {analysisResult.diagnostic.rationale[0]}
                      </div>
                    )}
                  </div>
                )}
                
                {/* Parts */}
                {analysisResult.parts && analysisResult.parts.length > 0 && showBottomPanels && (
                  <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
                    <div className="font-semibold text-foreground mb-2">🛒 Części przydatne do naprawy</div>
                    <ul className="text-sm space-y-1 text-muted-foreground">
                      {analysisResult.parts.map((part, i) => (
                        <li key={i} className="flex justify-between">
                          <span>{part.name} × {part.qty}</span>
                          <span className="text-foreground">{part.approxPrice ?? '—'} {part.unit || ''}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="text-xs text-muted-foreground mt-2">Kupisz w popularnych marketach (Castorama / OBI / Leroy Merlin).</div>
                  </div>
                )}
                
                {/* Safety Triage */}
                {analysisResult.safety?.flag && showBottomPanels && !analysisResult.diagnostic && (
                  <div className={`rounded-xl border p-4 ${
                    analysisResult.safety.level === 'critical'
                      ? 'bg-red-50 border-red-300'
                      : 'bg-orange-50 border-orange-200'
                  }`}>
                    <div className="flex items-start gap-3">
                      <AlertTriangle className={`w-5 h-5 mt-0.5 ${
                        analysisResult.safety.level === 'critical' ? 'text-red-800' : 'text-orange-700'
                      }`} />
                      <div className="flex-1">
                        <p className={`text-sm font-semibold ${
                          analysisResult.safety.level === 'critical' ? 'text-red-900' : 'text-orange-900'
                        }`}>
                          {analysisResult.safety.title || 'Wykryto potencjalne zagrożenie'}
                        </p>
                        <p className={`text-xs mt-1 ${
                          analysisResult.safety.level === 'critical' ? 'text-red-700' : 'text-orange-700'
                        }`}>
                          {analysisResult.safety.reason || analysisResult.safety.recommendation || 'Zalecamy kontakt z fachowcem.'}
                        </p>
                        {analysisResult.safety.actions?.length > 0 && (
                          <ul className="mt-3 space-y-1 text-xs text-slate-800">
                            {analysisResult.safety.actions.slice(0, 5).map((action, idx) => (
                              <li key={idx} className="flex gap-2">
                                <span className="font-semibold">{idx + 1}.</span>
                                <span>{action}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {analysisResult.safety.blockDIY && (
                          <div className="mt-3 text-xs font-medium text-red-800 bg-white/70 border border-red-200 rounded-lg px-3 py-2">
                            AI nie będzie proponować DIY przy tym ryzyku. Najbezpieczniej od razu wezwać fachowca.
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (isGuestMode) {
                              promptGuestSignup();
                              return;
                            }
                            navigate('/create-order', { state: buildCreateOrderState(analysisResult.orderDraft) });
                            if (mode === 'modal' && onClose) onClose();
                          }}
                          className="mt-3 w-full rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 transition-colors"
                        >
                          {isGuestMode ? "Załóż konto, aby wezwać fachowca" : "Wezwij fachowca pilnie"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Utwórz zlecenie w 1 kliknięciu (gdy Helpfli poleca fachowca i mamy draft) */}
                {showOrderCard && analysisResult.recommendation?.type === 'provider' && analysisResult.draftId && (
                  <div className="mt-3">
                    <button
                      onClick={async () => {
                        setSubmittingOneClick(true);
                        try {
                          const token = localStorage.getItem('token');
                          const res = await fetch(apiUrl(`/api/ai/drafts/${analysisResult.draftId}/submit`), {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              ...(token ? { Authorization: `Bearer ${token}` } : {})
                            },
                            body: JSON.stringify({})
                          });
                          const data = await res.json().catch(() => ({}));
                          if (res.ok && data.orderId) {
                            if (mode === 'modal' && onClose) onClose();
                            navigate(`/orders/${data.orderId}`);
                          } else {
                            throw new Error(data.message || 'Nie udało się utworzyć zlecenia');
                          }
                        } catch (err) {
                          console.error(err);
                          alert(err.message || 'Nie udało się utworzyć zlecenia. Spróbuj przejść do formularza.');
                        } finally {
                          setSubmittingOneClick(false);
                        }
                      }}
                      disabled={submittingOneClick}
                      className="w-full bg-amber-500 hover:bg-amber-600 text-white font-semibold px-4 py-3 rounded-xl text-sm flex items-center justify-center gap-2 disabled:opacity-70"
                    >
                      {submittingOneClick ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      {submittingOneClick ? 'Tworzę zlecenie...' : 'Utwórz zlecenie w 1 kliknięciu'}
                    </button>
                  </div>
                )}
                {/* Przycisk Utwórz zlecenie (gdy brak draftId lub inna ścieżka) */}
                {showOrderCard && analysisResult.serviceCandidate && (
                  <div className="mt-3">
                    <button
                      onClick={() => {
                        if (isGuestMode) {
                          promptGuestSignup();
                          return;
                        }
                        if (onCreateOrder) {
                          onCreateOrder({
                            description: input || 'Problem wykryty przez Asystenta AI',
                            service: analysisResult.serviceCandidate.code,
                            urgency: analysisResult.urgency || 'normal',
                            diySteps: analysisResult.diySteps,
                            parts: analysisResult.parts
                          });
                        } else {
                          navigate('/create-order', { state: buildCreateOrderState(analysisResult.orderDraft) });
                        }
                        if (mode === 'modal' && onClose) onClose();
                      }}
                      className="w-full btn-helpfli-primary px-4 py-2.5 text-sm flex items-center justify-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      Utwórz zlecenie na podstawie analizy
                    </button>
                  </div>
                )}
              </div>
            )}
            {busy && !msgs.some((m) => m.streaming) && <TypingBubble />}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Przesłane pliki - podgląd */}
      {attachedFiles.length > 0 && (
        <div className="px-3 py-2.5 border-t border-gray-200 bg-gray-50 md:px-6 md:py-3">
          <p className="text-xs text-indigo-700 mb-2">
            {uploading ? 'Wgrywam zdjęcie…' : 'Zdjęcie zostanie dołączone do rozmowy i ewentualnego zlecenia.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {attachedFiles.map((file, idx) => (
              <div key={idx} className="relative group">
                {file.type === 'image' ? (
                  <div className="w-20 h-20 rounded-lg overflow-hidden bg-gray-200">
                    <img src={filePreviewUrl(file)} alt={file.originalName} className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div className="w-20 h-20 rounded-lg bg-gray-200 flex items-center justify-center">
                    <Video className="w-6 h-6 text-gray-500" />
                  </div>
                )}
                <button
                  onClick={() => removeFile(idx)}
                  className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-3 h-3" />
                </button>
                <div className="text-xs text-gray-600 mt-1 truncate w-20">{file.originalName}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Input area - profesjonalny */}
      <div className="border-t border-gray-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 space-y-2.5 md:p-4 md:pb-4 md:pt-4 md:space-y-3">
        <div className="flex items-end gap-1.5 md:gap-2">
          <button
            onClick={() => setShowLiveCamera(true)}
            className="p-2 rounded-full hover:bg-gray-100 transition-colors flex-shrink-0"
            title="Kamera AI"
          >
            <Video className="w-5 h-5 text-gray-600" />
          </button>
          <label className="flex-shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/*"
              onChange={(e) => uploadFiles(e.target.files)}
              className="hidden"
              disabled={uploading}
            />
            <div className={`p-2 rounded-full hover:bg-gray-100 transition-colors cursor-pointer ${uploading ? 'opacity-50' : ''}`}>
              {uploading ? (
                <Loader2 className="w-5 h-5 text-gray-600 animate-spin" />
              ) : (
                <Paperclip className="w-5 h-5 text-gray-600" />
              )}
            </div>
          </label>
          <textarea
            disabled={isInitializing}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask();
              }
            }}
            placeholder={
              companyId
                ? "Np. zapytaj o zespół, obciążenie lub faktury…"
                : "Krótko opisz problem lub dodaj zdjęcie/film…"
            }
            className="flex-1 border border-gray-300 rounded-2xl px-3 py-2.5 pr-10 text-base leading-snug focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none max-h-36 md:max-h-40 md:px-4 md:text-sm"
            rows={2}
            style={{ minHeight: '48px' }}
          />
          <button
            onClick={ask}
            disabled={isInitializing || busy || uploading || (!input.trim() && attachedFiles.length === 0)}
            className="p-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md hover:shadow-lg flex-shrink-0"
            title="Wyślij"
          >
            {busy ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );

  const handleBackdropClick = () => {
    if (attachBus) {
      setInternalOpen(false);
      closeAI();
    } else {
      if (onClose) {
        onClose();
      }
    }
  };

  // Keep-alive dla trybu modal: po pierwszym otwarciu komponent zostaje w DOM
  // (ukryty przez display:none) — ponowne otwarcie/zamknięcie jest natychmiastowe,
  // bez kosztownego montowania całego czatu od zera.
  if (open) hasOpenedModalRef.current = true;
  const keepAliveHidden = !open && mode === 'modal' && hasOpenedModalRef.current;

  // Nie renderuj jeśli nie jest otwarty (chyba że to page mode lub keep-alive)
  if (!open && mode !== 'page' && !keepAliveHidden) {
    return null;
  }

  return (
    <div className={containerClass} style={keepAliveHidden ? { display: 'none' } : undefined} aria-hidden={keepAliveHidden || undefined}>
      {mode === 'modal' && (
        <div
          className="qs-ai-backdrop-in absolute inset-0 z-0 bg-black/55"
          onClick={handleBackdropClick}
          aria-hidden
        />
      )}

      {wrapperClass ? (
        <div className={wrapperClass}>
          {content}
        </div>
      ) : (
        <div
          className={
            mode === 'modal'
              ? 'relative z-10 flex min-h-0 w-full flex-1 flex-col md:h-auto md:min-h-0 md:flex-none md:items-center md:justify-center'
              : 'relative z-50'
          }
        >
          {content}
        </div>
      )}

      {/* Live Camera AI Modal */}
      <LiveCameraAI
        open={showLiveCamera}
        onClose={() => setShowLiveCamera(false)}
        onAnalyzeComplete={(result) => {
          const cameraResult = {
            ...result,
            nextStep: result.nextStep || 'clarify_camera'
          };
          setAnalysisResult(cameraResult);
          setShowLiveCamera(false);
          
          // Dodaj wiadomość z wynikami analizy
          let aiMessage = '';
          if (result.serviceCandidate) {
            aiMessage = `Widzę problem związany z ${result.serviceCandidate.name}. `;
            aiMessage += 'Zanim pokażę wykonawców albo utworzę zlecenie, doprecyzuj proszę co dokładnie się dzieje i gdzie potrzebujesz pomocy.';
          } else if (result.diySteps && result.diySteps.length > 0) {
            aiMessage = 'Mam wstępną analizę z kamery. Napisz proszę, czy chcesz najpierw bezpieczne kroki diagnostyczne, czy od razu szukać wykonawcy.';
          } else {
            aiMessage = 'Nie mam jeszcze pewnej analizy z kamery. Opisz krótko problem słownie, a poprowadzę Cię krok po kroku.';
          }
          
          setMsgs(prev => [...prev, { 
            role: 'assistant', 
            text: aiMessage,
            nextStep: 'clarify_camera',
            questions: [
              'Co dokładnie nie działa albo co widać na zdjęciu?',
              'W jakiej lokalizacji potrzebujesz pomocy?'
            ],
            createdAt: Date.now()
          }]);
          
          // Przewiń do końca, aby zobaczyć wyniki
          setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
          }, 100);
        }}
      />
    </div>
  );
}
