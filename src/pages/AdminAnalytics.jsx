import { apiUrl } from "@/lib/apiUrl";
import { useEffect, useMemo, useState } from "react";
import DiscoveryAdminStatus from "../components/discovery/DiscoveryAdminStatus";

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function fmt2(v) {
  return num(v).toFixed(2);
}

function fmtRate(r) {
  if (r == null || !Number.isFinite(Number(r))) return "—";
  return `${(Number(r) * 100).toFixed(2)}%`;
}

const FUNNEL_STEP_ORDER = [
  "page_view",
  "map_open",
  "search",
  "provider_view",
  "provider_contact",
  "quote_request",
  "order_cta_click",
  "order_form_start",
  "order_auth_required",
  "registration_start",
  "registration_success",
  "email_verification_success",
  "order_form_success",
  "onboarding_completed",
  "provider_profile_completed",
  "provider_services_updated",
  "offer_form_start",
  "offer_form_submit",
  "provider_offer_created",
  "order_accepted",
  "checkout_started",
  "checkout_abandoned",
  "payment_failed",
  "payment_succeeded"
];

const FUNNEL_STEP_LABELS = {
  page_view: "Odsłona strony",
  map_open: "Otwarcie mapy",
  search: "Wyszukiwanie",
  provider_view: "Profil wykonawcy",
  provider_contact: "Kontakt z wykonawcą",
  quote_request: "Zapytanie o wycenę",
  order_cta_click: "Kliknięcie: dodaj zlecenie",
  order_form_start: "Start formularza zlecenia",
  order_auth_required: "Brama potwierdzenia konta",
  registration_start: "Start rejestracji klienta",
  registration_success: "Utworzone konto klienta",
  email_verification_success: "Potwierdzony e-mail",
  order_form_success: "Sukces formularza zlecenia",
  onboarding_completed: "Ukończony onboarding",
  provider_profile_completed: "Uzupełniony profil wykonawcy",
  provider_services_updated: "Dodane usługi wykonawcy",
  offer_form_start: "Start formularza oferty",
  offer_form_submit: "Wysłana oferta",
  provider_offer_created: "Pierwsza oferta wykonawcy",
  order_accepted: "Zaakceptowane zlecenie",
  checkout_started: "Start płatności",
  checkout_abandoned: "Porzucona płatność",
  payment_failed: "Nieudana płatność",
  payment_succeeded: "Płatność zakończona"
};

function sortFunnelRows(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const order = Object.fromEntries(FUNNEL_STEP_ORDER.map((k, i) => [k, i]));
  return [...list].sort((a, b) => {
    const ai = order[a?._id] ?? 999;
    const bi = order[b?._id] ?? 999;
    if (ai !== bi) return ai - bi;
    return String(a?._id).localeCompare(String(b?._id));
  });
}

function fmtDeltaPp(a, b) {
  if (a == null || b == null || !Number.isFinite(Number(a)) || !Number.isFinite(Number(b))) return "—";
  const delta = (Number(a) - Number(b)) * 100;
  const sign = delta >= 0 ? "+" : "";
  return `${sign}${delta.toFixed(2)} pp`;
}

function fmtDeltaHours(a, b) {
  if (a == null || b == null || !Number.isFinite(Number(a)) || !Number.isFinite(Number(b))) return "—";
  const delta = Number(a) - Number(b);
  const sign = delta >= 0 ? "+" : "";
  return `${sign}${delta.toFixed(2)} h`;
}

function asText(v) {
  if (v == null) return "—";
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

function fmtDateTime(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pl-PL", { hour12: false });
}

export default function AdminAnalytics() {
  const token = localStorage.getItem("token");
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState({});
  const [funnelData, setFunnelData] = useState({ overall: [], client: [], provider: [] });
  const [funnelTab, setFunnelTab] = useState("overall");
  const [productInsights, setProductInsights] = useState(null);
  const [apiHealth, setApiHealth] = useState(null);
  const [opsHealth, setOpsHealth] = useState(null);
  const [notificationHealth, setNotificationHealth] = useState(null);
  const [aiInsights, setAiInsights] = useState(null);
  const [companyProCronHealth, setCompanyProCronHealth] = useState(null);
  const [monetization, setMonetization] = useState(null);
  const [proConversion, setProConversion] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl(`/api/admin/analytics/summary?from=${from}&to=${to}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const summaryJson = await res.json().catch(() => ({}));
      setSummary(summaryJson && typeof summaryJson === "object" ? summaryJson : {});

      const fRes = await fetch(
        apiUrl(`/api/telemetry/funnel?startDate=${from}T00:00:00.000Z&endDate=${to}T23:59:59.999Z`),
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const funnelJson = await fRes.json().catch(() => ({}));
      if (Array.isArray(funnelJson)) {
        setFunnelData({ overall: funnelJson, client: [], provider: [] });
      } else if (funnelJson && typeof funnelJson === "object") {
        setFunnelData({
          overall: Array.isArray(funnelJson.overall) ? funnelJson.overall : [],
          client: Array.isArray(funnelJson.client) ? funnelJson.client : [],
          provider: Array.isArray(funnelJson.provider) ? funnelJson.provider : []
        });
      } else {
        setFunnelData({ overall: [], client: [], provider: [] });
      }

      const [piRes, healthRes, opsRes, notificationRes, aiRes, cronHealthRes, monetRes, proConvRes] = await Promise.all([
        fetch(apiUrl(`/api/admin/analytics/product-insights?from=${from}&to=${to}`), {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(apiUrl(`/api/admin/analytics/api-health?from=${from}&to=${to}`), {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(apiUrl('/api/admin/analytics/ops-health'), {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(apiUrl(`/api/admin/notifications/stats?startDate=${from}T00:00:00.000Z&endDate=${to}T23:59:59.999Z`), {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(apiUrl(`/api/admin/analytics/ai-insights?from=${from}&to=${to}`), {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(apiUrl(`/api/admin/analytics/company-pro-cron-health`), {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(apiUrl(`/api/admin/analytics/monetization-summary?from=${from}&to=${to}`), {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(apiUrl(`/api/admin/analytics/pro-conversion?from=${from}&to=${to}`), {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      const piJson = await piRes.json().catch(() => null);
      setProductInsights(piJson && typeof piJson === "object" ? piJson : null);
      const hJson = await healthRes.json().catch(() => null);
      setApiHealth(hJson && typeof hJson === "object" ? hJson : null);
      const opsJson = await opsRes.json().catch(() => null);
      setOpsHealth(opsJson && typeof opsJson === "object" ? opsJson : null);
      const notificationJson = await notificationRes.json().catch(() => null);
      setNotificationHealth(notificationJson?.stats || null);
      const aiJson = await aiRes.json().catch(() => null);
      setAiInsights(aiJson && typeof aiJson === "object" ? aiJson : null);
      const cronHealthJson = await cronHealthRes.json().catch(() => null);
      setCompanyProCronHealth(cronHealthJson && typeof cronHealthJson === "object" ? cronHealthJson : null);
      const monetJson = await monetRes.json().catch(() => null);
      setMonetization(monetJson && typeof monetJson === "object" ? monetJson : null);
      const proConvJson = await proConvRes.json().catch(() => null);
      setProConversion(proConvJson && typeof proConvJson === "object" ? proConvJson : null);
    } catch (error) {
      console.error("AdminAnalytics load error:", error);
      setSummary({});
      setFunnelData({ overall: [], client: [], provider: [] });
      setProductInsights(null);
      setApiHealth(null);
      setOpsHealth(null);
      setNotificationHealth(null);
      setAiInsights(null);
      setCompanyProCronHealth(null);
      setMonetization(null);
      setProConversion(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  const kpi = summary?.kpi || {};
  const marketplace = summary?.marketplace || {};
  const marketplaceRows = Array.isArray(marketplace?.markets) ? marketplace.markets : [];
  const topServices = useMemo(() => (Array.isArray(summary?.topServices) ? summary.topServices : []), [summary]);
  const daily = useMemo(() => (Array.isArray(summary?.daily) ? summary.daily : []), [summary]);
  const funnelRows = useMemo(() => {
    const raw = funnelData?.[funnelTab] || funnelData?.overall || [];
    return sortFunnelRows(raw);
  }, [funnelData, funnelTab]);
  const aiNudge = productInsights?.aiNudge || {};
  const aiNudgeByKind = useMemo(
    () => (Array.isArray(aiNudge.byKind) ? aiNudge.byKind : []),
    [aiNudge.byKind]
  );
  const aiNudgeClickSource = useMemo(
    () => (Array.isArray(aiNudge.clickBySource) ? aiNudge.clickBySource : []),
    [aiNudge.clickBySource]
  );
  const traffic = productInsights?.traffic || {};
  const topPaths = useMemo(
    () => (Array.isArray(productInsights?.topPaths) ? productInsights.topPaths : []),
    [productInsights]
  );
  const dailyPv = useMemo(
    () => (Array.isArray(productInsights?.dailyPageViews) ? productInsights.dailyPageViews : []),
    [productInsights]
  );
  const topSearchesPi = useMemo(
    () => (Array.isArray(productInsights?.topSearches) ? productInsights.topSearches : []),
    [productInsights]
  );
  const zeroSearches = useMemo(
    () => (Array.isArray(productInsights?.zeroResultSearches) ? productInsights.zeroResultSearches : []),
    [productInsights]
  );
  const lowSearches = useMemo(
    () => (Array.isArray(productInsights?.lowResultSearches) ? productInsights.lowResultSearches : []),
    [productInsights]
  );
  const topReferrers = useMemo(
    () => (Array.isArray(productInsights?.topReferrers) ? productInsights.topReferrers : []),
    [productInsights]
  );
  const friction = productInsights?.friction || {};
  const conversionRates = productInsights?.conversion?.rates || {};
  const searchQualityBuckets = useMemo(
    () => (Array.isArray(productInsights?.searchQualityBuckets) ? productInsights.searchQualityBuckets : []),
    [productInsights]
  );
  const utmTop = useMemo(
    () => (Array.isArray(productInsights?.utmTop) ? productInsights.utmTop : []),
    [productInsights]
  );
  const retention = productInsights?.retention || {};
  const clientApiErrorsPi = useMemo(
    () => (Array.isArray(productInsights?.clientApiErrors) ? productInsights.clientApiErrors : []),
    [productInsights]
  );
  const searchApiHealth = apiHealth?.search || {};
  const aiKpi = aiInsights?.kpi || {};
  const aiAgents = useMemo(
    () => (Array.isArray(aiInsights?.agentBreakdown) ? aiInsights.agentBreakdown : []),
    [aiInsights]
  );
  const aiNextSteps = useMemo(
    () => (Array.isArray(aiInsights?.nextSteps) ? aiInsights.nextSteps : []),
    [aiInsights]
  );
  const aiServices = useMemo(
    () => (Array.isArray(aiInsights?.detectedServices) ? aiInsights.detectedServices : []),
    [aiInsights]
  );
  const aiQualityLevels = useMemo(
    () => (Array.isArray(aiInsights?.qualityLevels) ? aiInsights.qualityLevels : []),
    [aiInsights]
  );
  const aiOrderServices = useMemo(
    () => (Array.isArray(aiInsights?.aiOrdersByService) ? aiInsights.aiOrdersByService : []),
    [aiInsights]
  );
  const aiErrors = useMemo(
    () => (Array.isArray(aiInsights?.topErrors) ? aiInsights.topErrors : []),
    [aiInsights]
  );
  const aiPromptStats = aiInsights?.promptAnalytics || {};
  const aiProcess = aiInsights?.process || {};
  const aiCompanyPlanComparison = aiProcess?.companyPlanComparison || {};
  const aiCompanyPlanPro = aiCompanyPlanComparison?.pro || {};
  const aiCompanyPlanNonPro = aiCompanyPlanComparison?.nonPro || {};
  const companyPlanDelta = {
    offerCoveragePp: fmtDeltaPp(aiCompanyPlanPro.offerCoverageRate, aiCompanyPlanNonPro.offerCoverageRate),
    acceptancePp: fmtDeltaPp(aiCompanyPlanPro.acceptanceRate, aiCompanyPlanNonPro.acceptanceRate),
    firstOfferHours: fmtDeltaHours(aiCompanyPlanPro.avgFirstOfferHours, aiCompanyPlanNonPro.avgFirstOfferHours)
  };
  const aiProcessFunnel = useMemo(
    () => (Array.isArray(aiProcess?.funnel) ? aiProcess.funnel : []),
    [aiProcess]
  );
  const aiOfferStatuses = useMemo(
    () => (Array.isArray(aiProcess?.offerStatuses) ? aiProcess.offerStatuses : []),
    [aiProcess]
  );
  const aiOfferQuality = aiProcess?.offerQuality || {};
  const aiMessagePreflight = aiProcess?.messagePreflight || {};
  const aiOfferFormPreflight = aiProcess?.offerFormPreflight || {};
  const aiChatModeration = aiProcess?.chatModeration || {};
  const aiChatModerationReasons = aiChatModeration?.reasons || {};
  const aiCompanyPro = aiProcess?.companyPro || {};
  const cronHealth = companyProCronHealth?.health || {};
  const aiOfferFormPreflightDaily = useMemo(
    () => (Array.isArray(aiOfferFormPreflight?.daily) ? aiOfferFormPreflight.daily : []),
    [aiOfferFormPreflight]
  );
  const aiMessagePreflightByMode = useMemo(
    () => (Array.isArray(aiMessagePreflight?.byMode) ? aiMessagePreflight.byMode : []),
    [aiMessagePreflight]
  );
  const aiOfferQualityBuckets = useMemo(
    () => (Array.isArray(aiOfferQuality?.buckets) ? aiOfferQuality.buckets : []),
    [aiOfferQuality]
  );
  const aiStartPrompts = useMemo(
    () => (Array.isArray(aiPromptStats?.startPrompts) ? aiPromptStats.startPrompts : []),
    [aiPromptStats]
  );
  const aiProviderDiscovery = useMemo(
    () => (Array.isArray(aiPromptStats?.providerDiscovery) ? aiPromptStats.providerDiscovery : []),
    [aiPromptStats]
  );
  const statusCodesHealth = useMemo(
    () => (Array.isArray(searchApiHealth?.statusCodes) ? searchApiHealth.statusCodes : []),
    [searchApiHealth]
  );

  if (loading) {
    return <div className="max-w-6xl mx-auto p-3 sm:p-6">Ładowanie…</div>;
  }

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-6 space-y-6">
      <h1 className="text-2xl font-bold">Admin Analytics</h1>
      <DiscoveryAdminStatus />
      <p className="text-sm text-gray-600 max-w-3xl">
        Metryki biznesowe poniżej. Sekcja „Ruch i wyszukiwania” korzysta z telemetrii (zdarzenia po zgodzie na cookies;
        wyszukiwania na /home zapisują liczbę wyników — widać zapytania bez dopasowania).
      </p>

      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-sm">Od <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="border rounded p-1" /></label>
        <label className="text-sm">Do <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="border rounded p-1" /></label>
        <button onClick={load} className="px-3 py-2 rounded bg-indigo-600 text-white">Odśwież</button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Zlecenia" value={asText(num(kpi.orders))} />
        <Card title="Opłacone" value={asText(num(kpi.ordersPaid))} />
        <Card title="Obrót (PLN)" value={asText(fmt2(num(kpi.revenue) / 100))} />
        <Card title="Średnia wartość (PLN)" value={asText(fmt2(num(kpi.avgOrder) / 100))} />
      </div>

      <h2 className="text-lg font-semibold text-slate-800 pt-2">Marketplace i pokrycie ofertami</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Zlecenia bez oferty" value={asText(num(marketplace.ordersWithoutOffers))} />
        <Card title="Pokrycie ofertami" value={fmtRate(marketplace.offerCoverageRate)} />
        <Card title="Śr. czas do 1. oferty" value={marketplace.avgFirstOfferHours == null ? "—" : `${asText(marketplace.avgFirstOfferHours)} h`} />
        <Card title="Konwersja do płatności Helpfli" value={fmtRate(marketplace.platformPaymentRate)} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Rynki bez aktywnego wykonawcy" value={asText(num(marketplace.marketsWithoutProviderSupply))} />
      </div>
      <Panel title="Popyt i skuteczność według usługi oraz miasta">
        <SimpleTable
          headers={["Usługa", "Miasto", "Wykonawcy", "Zlecenia", "Z ofertą", "Pokrycie", "Śr. 1. oferta", "Płatność Helpfli"]}
          rows={marketplaceRows.map((row) => [
            asText(row?.service || "—"),
            asText(row?.city || "—"),
            asText(num(row?.providersAvailable)),
            asText(num(row?.orders)),
            asText(num(row?.ordersWithOffers)),
            fmtRate(num(row?.orders) ? num(row?.ordersWithOffers) / num(row?.orders) : null),
            row?.avgFirstOfferHours == null ? "—" : `${asText(row.avgFirstOfferHours)} h`,
            fmtRate(num(row?.orders) ? num(row?.paidOrders) / num(row?.orders) : null),
          ])}
        />
      </Panel>

      <h2 className="text-lg font-semibold text-slate-800 pt-2">Maile i powiadomienia</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Wysłane / dostarczone" value={asText(num(notificationHealth?.byStatus?.sent) + num(notificationHealth?.byStatus?.delivered))} />
        <Card title="Nieudane" value={asText(num(notificationHealth?.failed))} />
        <Card title="Skuteczność wysyłki" value={notificationHealth?.successRate == null ? "—" : `${asText(notificationHealth.successRate)}%`} />
        <Card title="Wiadomości e-mail" value={asText(num(notificationHealth?.byChannel?.email))} />
      </div>
      <p className="text-xs text-slate-500">
        Panel mierzy przyjęcie wiadomości przez dostawcę. Dostarczenie do skrzynki i reputację domeny trzeba dodatkowo kontrolować w panelu Resend/SMTP oraz DNS (SPF, DKIM, DMARC).
      </p>

      <h2 className="text-lg font-semibold text-slate-800 pt-2">Monitoring produkcji</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Stripe: błędne webhooki (24 h)" value={asText(num(opsHealth?.stripe?.failed24h))} />
        <Card title="Stripe: zablokowane przetwarzanie" value={asText(num(opsHealth?.stripe?.staleProcessing))} />
        <Card title="Nierozwiązane błędy płatności" value={asText(num(opsHealth?.stripe?.unresolvedPaymentErrors))} />
        <Card title="Backup świeży (≤30 h)" value={opsHealth?.backup?.fresh ? "TAK" : "NIE"} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Ostatni backup" value={fmtDateTime(opsHealth?.backup?.latestBackupAt)} />
        <Card title="Sentry" value={opsHealth?.configuration?.sentry ? "skonfigurowany" : "brak"} />
        <Card title="Stripe webhook" value={opsHealth?.configuration?.stripeWebhook ? "skonfigurowany" : "brak"} />
        <Card title="E-mail" value={asText(opsHealth?.configuration?.emailProvider || "brak")} />
      </div>

      <h2 className="text-lg font-semibold text-slate-800 pt-2">Monetyzacja i PRO</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Aktywne subskrypcje" value={asText(num(monetization?.subscriptions?.activeCount))} />
        <Card title="MRR subskrypcji (PLN)" value={asText(num(monetization?.subscriptions?.mrrPLN))} />
        <Card title="Przychód promocji (PLN)" value={asText(num(monetization?.promotions?.revenuePLN))} />
        <Card title="Wykonawcy PRO" value={asText(num(monetization?.subscriptions?.proProvidersCount))} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Subskrypcje wg planu (aktywne)">
          <SimpleTable
            headers={["Plan", "Użytkowników"]}
            rows={(monetization?.subscriptions?.byPlan || []).map((r) => [
              asText(r?.planKey),
              asText(num(r?.count)),
            ])}
          />
        </Panel>
        <Panel title="Konwersje PRO (okres)">
          <SimpleTable
            headers={["Segment", "Wartość"]}
            rows={[
              ["Nowi PRO (wykonawcy)", asText(num(proConversion?.conversions?.providers))],
              ["Nowi PRO (klienci)", asText(num(proConversion?.conversions?.clients))],
              ["Churn rate (%)", asText(proConversion?.churn?.rate ?? "—")],
              ["Aktywne subskrypcje", asText(num(proConversion?.summary?.totalActive))],
            ]}
          />
        </Panel>
      </div>

      <h2 className="text-lg font-semibold text-slate-800 pt-2">AI Concierge i automatyzacja</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Zapytania AI" value={asText(num(aiKpi.requests))} />
        <Card title="Sesje AI" value={asText(num(aiKpi.uniqueSessions))} />
        <Card title="Zlecenia z AI" value={asText(num(aiKpi.ordersFromAi))} />
        <Card title="Safety alerty" value={asText(num(aiKpi.safetyAlerts))} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="AI success rate" value={fmtRate(aiKpi.successRate)} />
        <Card title="AI failure rate" value={fmtRate(aiKpi.failureRate)} />
        <Card title="Śr. czas AI (ms)" value={asText(aiKpi.avgResponseTime ?? "—")} />
        <Card title="Śr. jakość briefu" value={aiKpi.avgBriefQuality != null ? `${asText(aiKpi.avgBriefQuality)}%` : "—"} />
      </div>

      <h3 className="text-base font-semibold text-slate-800 pt-1">AI proces: od rozmowy do realizacji</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="AI sesja → zlecenie" value={fmtRate(aiProcess.aiSessionToOrderRate)} />
        <Card title="AI zlecenia z ofertami" value={fmtRate(aiProcess.aiOrderOfferRate)} />
        <Card title="AI zlecenia zaakceptowane" value={fmtRate(aiProcess.aiOrderAcceptedRate)} />
        <Card title="AI zlecenia ukończone" value={fmtRate(aiProcess.aiOrderCompletedRate)} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="AI brief coverage" value={fmtRate(aiProcess.aiBriefCoverageRate)} />
        <Card title="AI context handoff" value={fmtRate(aiProcess.aiContextCoverageRate)} />
        <Card title="Śr. ofert / AI zlecenie" value={asText(aiProcess.avgOffersPerAiOrder ?? "—")} />
        <Card title="AI safety w zleceniach" value={asText(num(aiProcess.aiOrdersWithSafety))} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="AI: lejek procesu">
          <SimpleTable
            headers={["Etap", "Liczba"]}
            rows={aiProcessFunnel.map((row) => [asText(row?.step), asText(num(row?.count))])}
          />
        </Panel>
        <Panel title="AI: statusy ofert do zleceń AI">
          <SimpleTable
            headers={["Status oferty", "Oferty", "Śr. kwota"]}
            rows={aiOfferStatuses.map((row) => [
              asText(row?.status),
              asText(num(row?.count)),
              row?.avgAmount != null ? `${asText(row.avgAmount)} zł` : "—",
            ])}
          />
        </Panel>
      </div>

      <h3 className="text-base font-semibold text-slate-800 pt-1">AI jakość ofert providerów</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Oferty z oceną AI" value={asText(num(aiOfferQuality.measuredOffers))} />
        <Card title="Śr. jakość oferty" value={aiOfferQuality.avgQuality != null ? `${asText(aiOfferQuality.avgQuality)}%` : "—"} />
        <Card title="Oferty 80%+" value={fmtRate(aiOfferQuality.highQualityRate)} />
        <Card title="Wysłane mimo ostrzeżeń" value={fmtRate(aiOfferQuality.warningSendRate)} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card
          title="Oferty: mimo to poniżej 45% (zapis w DB)"
          value={asText(num(aiOfferQuality.lowQualityOverrideSends))}
        />
      </div>

      <Panel title="AI: jakość ofert a akceptacja">
        <SimpleTable
          headers={["Jakość", "Oferty", "Zaakceptowane", "Acceptance rate", "Śr. kwota"]}
          rows={aiOfferQualityBuckets.map((row) => [
            asText(row?.bucket),
            asText(num(row?.count)),
            asText(num(row?.accepted)),
            fmtRate(row?.acceptanceRate),
            row?.avgAmount != null ? `${asText(row.avgAmount)} zł` : "—",
          ])}
        />
      </Panel>

      <h3 className="text-base font-semibold text-slate-800 pt-1">Formularz oferty — twarda blokada (preflight poniżej 45%)</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Zablokowane próby" value={asText(num(aiOfferFormPreflight.blocked))} />
        <Card title="Potwierdzenie mimo to" value={asText(num(aiOfferFormPreflight.override))} />
        <Card title="Override rate" value={fmtRate(aiOfferFormPreflight.overrideRate)} />
        <Card
          title="Override / blocked"
          value={fmtRate(
            num(aiOfferFormPreflight.blocked) > 0
              ? num(aiOfferFormPreflight.override) / num(aiOfferFormPreflight.blocked)
              : null
          )}
        />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Wysłane oferty (submit)" value={asText(num(aiOfferFormPreflight.sent))} />
        <Card title="Submit z override" value={asText(num(aiOfferFormPreflight.sentWithOverride))} />
        <Card title="Submit override rate" value={fmtRate(aiOfferFormPreflight.submitOverrideRate)} />
        <Card title="Śr. score przy submit" value={aiOfferFormPreflight.avgSubmitScore != null ? `${asText(aiOfferFormPreflight.avgSubmitScore)}%` : "—"} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card
          title="Śr. score przy submit z override"
          value={aiOfferFormPreflight.avgSubmitScoreWithOverride != null ? `${asText(aiOfferFormPreflight.avgSubmitScoreWithOverride)}%` : "—"}
        />
      </div>
      <Panel title="Trend dzienny: submit vs submit z override">
        <SimpleTable
          headers={["Data", "Submit", "Submit z override", "Override rate"]}
          rows={aiOfferFormPreflightDaily.map((row) => [
            asText(row?.date),
            asText(num(row?.sent)),
            asText(num(row?.sentWithOverride)),
            fmtRate(row?.overrideRate),
          ])}
        />
      </Panel>

      <h3 className="text-base font-semibold text-slate-800 pt-1">Firma PRO: shortlist, follow-up i SLA</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Shortlist wygenerowane" value={asText(num(aiCompanyPro.shortlistGenerated))} />
        <Card title="Follow-up wysłane" value={asText(num(aiCompanyPro.followupSent))} />
        <Card title="Auto follow-up wysłane" value={asText(num(aiCompanyPro.autoFollowupSent))} />
        <Card title="Auto follow-up cron runs" value={asText(num(aiCompanyPro.autoFollowupCronRuns))} hint="Liczba zakończonych przebiegów cron auto-follow-up w wybranym zakresie." />
        <Card title="SLA breach (wykryte)" value={asText(num(aiCompanyPro.slaBreaches))} />
        <Card title="Follow-up / shortlist" value={fmtRate(aiCompanyPro.followupPerShortlistRate)} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Cron health: status" value={asText(cronHealth.lastStatus || '—')} hint="Ostatni znany status joba: running/ok/error." />
        <Card title="Cron health: stale" value={companyProCronHealth?.stale ? 'TAK' : 'NIE'} hint="TAK oznacza brak świeżego zakończonego runu względem progu stale." />
        <Card title="Cron health: spec" value={asText(cronHealth.scheduledSpec || '—')} hint="Aktualny cron spec uruchamiania joba." />
        <Card title="Cron health: last finish" value={fmtDateTime(cronHealth.lastRunFinishedAt)} hint="Data i czas ostatniego zakończonego przebiegu joba." />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Auto follow-up / shortlist" value={fmtRate(aiCompanyPro.autoFollowupPerShortlistRate)} />
        <Card title="SLA breach / shortlist" value={fmtRate(aiCompanyPro.slaBreachRateVsShortlist)} />
        <Card title="SLA breach: brak 1. oferty" value={asText(num(aiCompanyPro.slaBreachesFirstOffer))} />
        <Card title="SLA breach: brak 1. kwalifikowanej" value={asText(num(aiCompanyPro.slaBreachesQualifiedOffer))} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Auto FU: śledzone ordery" value={asText(num(aiCompanyPro.autoFollowupTrackedOrders))} hint="Liczba zleceń, dla których wystąpił auto-follow-up i można mierzyć efekt." />
        <Card title="Auto FU: sukces <=12h" value={asText(num(aiCompanyPro.autoFollowupSuccessWithin12h))} hint="Liczba orderów, gdzie po auto-follow-up pojawiła się oferta z aiQuality >=45% w 12h." />
        <Card title="Auto FU: success rate <=12h" value={fmtRate(aiCompanyPro.autoFollowupSuccessWithin12hRate)} hint="Udział sukcesów <=12h względem śledzonych orderów." />
        <Card title="Auto FU: sukces <=24h" value={asText(num(aiCompanyPro.autoFollowupSuccessWithin24h))} hint="Liczba orderów z sukcesem w oknie 24h." />
        <Card title="Auto FU: success rate <=24h" value={fmtRate(aiCompanyPro.autoFollowupSuccessWithin24hRate)} hint="Udział sukcesów <=24h względem śledzonych orderów." />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Auto FU: sukces <=48h" value={asText(num(aiCompanyPro.autoFollowupSuccessWithin48h))} hint="Liczba orderów z sukcesem w oknie 48h." />
        <Card title="Auto FU: success rate <=48h" value={fmtRate(aiCompanyPro.autoFollowupSuccessWithin48hRate)} hint="Udział sukcesów <=48h względem śledzonych orderów." />
      </div>
      <h3 className="text-base font-semibold text-slate-800 pt-1">Porównanie firm PRO vs non-PRO (zlecenia AI)</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="PRO: zlecenia" value={asText(num(aiCompanyPlanPro.orders))} />
        <Card title="non-PRO: zlecenia" value={asText(num(aiCompanyPlanNonPro.orders))} />
        <Card title="PRO: offer coverage" value={fmtRate(aiCompanyPlanPro.offerCoverageRate)} />
        <Card title="non-PRO: offer coverage" value={fmtRate(aiCompanyPlanNonPro.offerCoverageRate)} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="PRO: acceptance rate" value={fmtRate(aiCompanyPlanPro.acceptanceRate)} />
        <Card title="non-PRO: acceptance rate" value={fmtRate(aiCompanyPlanNonPro.acceptanceRate)} />
        <Card title="PRO: avg 1st offer (h)" value={aiCompanyPlanPro.avgFirstOfferHours != null ? asText(aiCompanyPlanPro.avgFirstOfferHours) : "—"} />
        <Card title="non-PRO: avg 1st offer (h)" value={aiCompanyPlanNonPro.avgFirstOfferHours != null ? asText(aiCompanyPlanNonPro.avgFirstOfferHours) : "—"} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="DELTA coverage (PRO - non-PRO)" value={companyPlanDelta.offerCoveragePp} />
        <Card title="DELTA acceptance (PRO - non-PRO)" value={companyPlanDelta.acceptancePp} />
        <Card title="DELTA avg 1st offer (h)" value={companyPlanDelta.firstOfferHours} />
      </div>

      <h3 className="text-base font-semibold text-slate-800 pt-1">AI pre-send wiadomości providera</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Soft-blocki (<55%)" value={asText(num(aiMessagePreflight.blocked))} />
        <Card title="Wyślij mimo to" value={asText(num(aiMessagePreflight.override))} />
        <Card title="Override rate" value={fmtRate(aiMessagePreflight.overrideRate)} />
        <Card title="Współczynnik poprawy" value={aiMessagePreflight.overrideRate != null ? `${asText((100 - (Number(aiMessagePreflight.overrideRate) * 100)).toFixed(2))}%` : "—"} />
      </div>
      <Panel title="AI pre-send: rozbicie po trybach">
        <SimpleTable
          headers={["Tryb", "Wysłane", "Soft-blocki", "Wyślij mimo to", "Override rate", "Block / sent"]}
          rows={aiMessagePreflightByMode.map((row) => [
            asText(row?.mode),
            asText(num(row?.sent)),
            asText(num(row?.blocked)),
            asText(num(row?.override)),
            fmtRate(row?.overrideRate),
            fmtRate(row?.blockRatePerSent),
          ])}
        />
      </Panel>

      <h3 className="text-base font-semibold text-slate-800 pt-1">Czat przed ofertą — anty-omijanie</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Maskowanie kontaktu" value={asText(num(aiChatModeration.preofferContactMasked))} />
        <Card title="Blokady limitu pytań" value={asText(num(aiChatModeration.preofferLimitBlocked))} />
        <Card title="Blokady załączników" value={asText(num(aiChatModeration.preofferAttachmentsBlocked))} />
        <Card title="Skrócone wiadomości" value={asText(num(aiChatModeration.preofferTextTruncated))} />
      </div>
      <Panel title="Anty-omijanie: powody maskowania">
        <SimpleTable
          headers={["Powód", "Wystąpienia"]}
          rows={[
            ["Telefon", num(aiChatModerationReasons.phone)],
            ["E-mail", num(aiChatModerationReasons.email)],
            ["Link", num(aiChatModerationReasons.link)],
            ["Social/komunikator", num(aiChatModerationReasons.social)],
            ["Obfuskacja kontaktu", num(aiChatModerationReasons.obfuscated)],
          ]}
        />
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="AI: agenci i stabilność">
          <SimpleTable
            headers={["Agent", "Requesty", "Śr. ms", "Błędy", "Failure rate"]}
            rows={aiAgents.map((a) => [
              asText(a?.agent),
              asText(num(a?.count)),
              asText(num(a?.avgMs)),
              asText(num(a?.failures)),
              fmtRate(a?.failureRate),
            ])}
          />
        </Panel>
        <Panel title="AI: kolejne kroki użytkownika">
          <SimpleTable
            headers={["Next step", "Razy"]}
            rows={aiNextSteps.map((s) => [asText(s?.nextStep), asText(num(s?.count))])}
          />
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="AI: wykryte usługi">
          <SimpleTable
            headers={["Usługa", "Razy"]}
            rows={aiServices.map((s) => [asText(s?.service), asText(num(s?.count))])}
          />
        </Panel>
        <Panel title="AI: jakość briefów i zlecenia z AI">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <SimpleTable
              headers={["Poziom", "Zlecenia"]}
              rows={aiQualityLevels.map((q) => [asText(q?.level), asText(num(q?.count))])}
            />
            <SimpleTable
              headers={["Usługa", "Zlecenia z AI"]}
              rows={aiOrderServices.map((s) => [asText(s?.service), asText(num(s?.count))])}
            />
          </div>
        </Panel>
      </div>

      {aiErrors.length > 0 && (
        <Panel title="AI: najczęstsze błędy">
          <SimpleTable
            headers={["Typ", "Błąd", "Razy"]}
            rows={aiErrors.map((e) => [asText(e?.type), asText(e?.error).slice(0, 120), asText(num(e?.count))])}
          />
        </Panel>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="AI prompty startowe" value={asText(num(aiStartPrompts.reduce((sum, row) => sum + num(row?.count), 0)))} />
        <Card title="AI wybór usługi" value={asText(num(aiProviderDiscovery.reduce((sum, row) => sum + num(row?.count), 0)))} />
        <Card title="AI → profil providera" value={asText(num(aiPromptStats.aiProviderViews))} />
        <Card title="AI → zlecenie do providera" value={asText(num(aiPromptStats.aiProviderOrderCtas))} />
      </div>

      <h3 className="text-base font-semibold text-slate-800 pt-1">AI Concierge — dymki (nudge widget)</h3>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card title="Nudge: wyświetlenia" value={asText(num(aiNudge.shown))} />
        <Card title="Nudge: kliknięcia" value={asText(num(aiNudge.clicked))} />
        <Card title="Nudge: zamknięcia" value={asText(num(aiNudge.dismissed))} />
        <Card title="CTR nudge (klik / show)" value={fmtRate(aiNudge.clickRate)} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Nudge: typ triggera (shown)">
          <SimpleTable
            headers={["Trigger", "Wyświetlenia"]}
            rows={aiNudgeByKind.map((r) => [asText(r?.kind), asText(num(r?.count))])}
          />
        </Panel>
        <Panel title="Nudge: źródło kliknięcia">
          <SimpleTable
            headers={["Źródło", "Kliknięcia"]}
            rows={aiNudgeClickSource.map((r) => [asText(r?.source), asText(num(r?.count))])}
          />
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="AI: skuteczność promptów startowych">
          <SimpleTable
            headers={["Źródło", "Prompt", "Kliknięcia"]}
            rows={aiStartPrompts.map((p) => [
              asText(p?.source),
              asText(p?.query).slice(0, 120),
              asText(num(p?.count)),
            ])}
          />
        </Panel>
        <Panel title="AI: najczęściej wybierane usługi">
          <SimpleTable
            headers={["Usługa", "Kliknięcia"]}
            rows={aiProviderDiscovery.map((p) => [asText(p?.service), asText(num(p?.count))])}
          />
        </Panel>
      </div>

      <h2 className="text-lg font-semibold text-slate-800 pt-2">Ruch i wyszukiwania (produkt)</h2>
      <p className="text-sm text-slate-600 -mt-4 max-w-3xl">
        <strong>Wejścia (sesje)</strong> liczy 1× na sesję przeglądarki (także bez zgody na cookies analityczne).
        <strong> Telemetria page_view</strong> to każda odsłona — tylko po akceptacji analityki.
        Licznik „GET /api/search” to logi backendu, nie odsłony stron.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
        <Card title="Wejścia (sesje)" value={asText(num(traffic.allVisits))} />
        <Card title="Telemetria (page_view)" value={asText(num(traffic.pageViews))} />
        <Card title="Sesje (szac.)" value={asText(num(traffic.distinctSessionsApprox))} />
        <Card title="Zdarzenia wyszukiwania" value={asText(num(traffic.searchEvents))} />
        <Card title="Zakres" value={productInsights?.range ? `${productInsights.range.from} → ${productInsights.range.to}` : "—"} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card title="Konwersja: wyszukiwanie / odsłona" value={fmtRate(conversionRates.searchPerPageView)} />
        <Card title="Konwersja: profil / wyszukiwanie" value={fmtRate(conversionRates.providerViewPerSearch)} />
        <Card title="Konwersja: zapytanie o wycenę / profil" value={fmtRate(conversionRates.quotePerProviderView)} />
        <Card title="Konwersja: sukces zlecenia / odsłona" value={fmtRate(conversionRates.orderSuccessPerPageView)} />
        <Card title="Formularz / kliknięcie CTA" value={fmtRate(conversionRates.orderFormPerCta)} />
        <Card title="Utworzone konto / start rejestracji" value={fmtRate(conversionRates.registrationSuccessPerStart)} />
        <Card title="Zweryfikowany e-mail / utworzone konto" value={fmtRate(conversionRates.verificationPerRegistration)} />
        <Card title="Wysłane zlecenie / start formularza" value={fmtRate(conversionRates.orderSuccessPerFormStart)} />
        <Card title="Wysłane zlecenie / brama konta" value={fmtRate(conversionRates.orderSuccessAfterAuthGate)} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card
          title="Powroty (2+ dni z page_view, zalogowani)"
          value={
            retention.usersWithPageViews != null
              ? `${asText(num(retention.returningUsers))} / ${asText(num(retention.usersWithPageViews))} (${fmtRate(retention.returningRate)})`
              : "—"
          }
        />
        <Card title="GET /api/search: próbek (log)" value={asText(num(searchApiHealth.samples))} />
        <Card title="GET /api/search: śr. czas (ms)" value={asText(searchApiHealth.avgMs != null ? searchApiHealth.avgMs : "—")} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Jakość wyników wyszukiwania (liczba wykonawców)">
          <SimpleTable
            headers={["Bucket", "Zdarzeń search"]}
            rows={searchQualityBuckets.map((r) => [asText(r?.bucket), asText(num(r?.count))])}
          />
        </Panel>
        <Panel title="Błędy API (klient, telemetria)">
          <SimpleTable
            headers={["Endpoint", "Razy"]}
            rows={clientApiErrorsPi.map((r) => [asText(r?.endpoint), asText(num(r?.count))])}
          />
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="UTM (top kampanie, page_view)">
          <SimpleTable
            headers={["Źródło", "Medium", "Kampania", "Wejść"]}
            rows={utmTop.map((u) => [
              asText(u?.source),
              asText(u?.medium),
              asText(u?.campaign),
              asText(num(u?.count)),
            ])}
          />
        </Panel>
        <Panel title="GET /api/search: kody HTTP (serwer)">
          <SimpleTable
            headers={["Status", "Razy"]}
            rows={statusCodesHealth.map((s) => [asText(s?.status), asText(num(s?.count))])}
          />
          <p className="text-xs text-gray-500 mt-2">
            Czasy z próbek serwera (ostatnie ~72 h w logu); zakres dat filtruje rekordy w bazie.
          </p>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Najczęstsze ścieżki (URL)">
          <SimpleTable
            headers={["Ścieżka", "Odsłony", "Unikalni (userId)"]}
            rows={topPaths.map((p) => [
              asText(p?.path || p?._id || "—"),
              asText(num(p?.views)),
              asText(num(p?.uniqueUsers)),
            ])}
          />
        </Panel>
        <Panel title="Skąd przychodzą (referrer, jeśli znany)">
          <SimpleTable
            headers={["Referrer (skrót)", "Wejść"]}
            rows={topReferrers.map((r) => [asText(r?.referrer), asText(num(r?.count))])}
          />
        </Panel>
      </div>

      <Panel title="Odsłony wg dnia">
        <SimpleTable
          headers={["Data", "Odsłony"]}
          rows={dailyPv.map((d) => [asText(d?._id), asText(num(d?.views))])}
        />
      </Panel>

      <Panel title="Najczęstsze zapytania w wyszukiwarce (Home)">
        <SimpleTable
          headers={["Zapytanie", "Razy", "Śr. wyników", "Zerowych wyników"]}
          rows={topSearchesPi.map((s) => [
            asText(s?.query),
            asText(num(s?.count)),
            asText(fmt2(num(s?.avgResults))),
            asText(num(s?.zeroHits)),
          ])}
        />
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Wyszukiwania bez wyników (0 wykonawców)">
          <SimpleTable
            headers={["Zapytanie", "Razy"]}
            rows={zeroSearches.map((s) => [asText(s?.query), asText(num(s?.count))])}
          />
        </Panel>
        <Panel title="Niski wynik wyszukiwania (1–3 wykonawców)">
          <SimpleTable
            headers={["Zapytanie", "Razy"]}
            rows={lowSearches.map((s) => [asText(s?.query), asText(num(s?.count))])}
          />
        </Panel>
      </div>

      <Panel title="Tarcie: porzucenia formularza zlecenia i spory (telemetria)">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="text-sm font-medium text-slate-700 mb-1">Porzucenie: tworzenie zlecenia (krok)</div>
            <SimpleTable
              headers={["Krok / lastStep", "Razy"]}
              rows={(friction.orderFormAbandonByStep || []).map((r) => [asText(r?.step), asText(num(r?.count))])}
            />
          </div>
          <div>
            <div className="text-sm font-medium text-slate-700 mb-1">Spory: powód (jeśli zapisany)</div>
            <SimpleTable
              headers={["Powód", "Razy"]}
              rows={(friction.disputesByReason || []).map((r) => [asText(r?.reason), asText(num(r?.count))])}
            />
          </div>
        </div>
      </Panel>

      <Panel title="Lejek konwersji (telemetria)">
        <div className="flex flex-wrap gap-2 mb-3">
          {[
            { id: "overall", label: "Ogółem" },
            { id: "client", label: "Klient" },
            { id: "provider", label: "Wykonawca" }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFunnelTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition ${
                funnelTab === tab.id
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <SimpleTable
          headers={["Etap", "Typ (raw)", "Zdarzenia", "Unikalni użytkownicy"]}
          rows={funnelRows.map((r) => [
            FUNNEL_STEP_LABELS[r?._id] || asText(r?._id),
            asText(r?._id),
            asText(num(r?.count)),
            asText(num(r?.uniqueUsers))
          ])}
        />
        <p className="text-xs text-gray-500 mt-2">
          Zakładka „Klient” / „Wykonawca” wymaga zalogowanych użytkowników z przypisaną rolą w bazie.
        </p>
      </Panel>

      <Panel title="Top usługi">
        <SimpleTable
          headers={["Usługa", "Zlecenia", "Przychód (PLN)"]}
          rows={topServices.map((s) => [
            asText(s?._id || "—"),
            asText(num(s?.count)),
            asText(fmt2(num(s?.revenue) / 100)),
          ])}
        />
      </Panel>

      <Panel title="Trend dzienny (ostatnie 14)">
        <SimpleTable
          headers={["Data", "Zlecenia", "Opłacone", "Przychód (PLN)"]}
          rows={daily.slice(-14).map((d) => [
            asText(d?._id || "—"),
            asText(num(d?.orders)),
            asText(num(d?.paid)),
            asText(fmt2(num(d?.revenue) / 100)),
          ])}
        />
      </Panel>
    </div>
  );
}

function Card({ title, value, hint = "" }) {
  return (
    <div className="border rounded-2xl p-3 sm:p-4 bg-white min-w-0" title={hint || undefined}>
      <div className="text-sm text-gray-600 break-words">{title}</div>
      <div className="text-xl sm:text-2xl font-semibold break-words">{value}</div>
    </div>
  );
}

function Panel({ title, children }) {
  return (
    <div className="border rounded-2xl p-3 sm:p-4 bg-white">
      <div className="font-semibold mb-2">{title}</div>
      {children}
    </div>
  );
}

function SimpleTable({ headers, rows }) {
  return (
    <div className="overflow-x-auto -mx-2 px-2 sm:mx-0 sm:px-0">
      <table className="min-w-[640px] sm:min-w-full text-xs sm:text-sm">
        <thead>
          <tr className="text-left border-b">
            {headers.map((h) => <th key={h} className="p-2">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b">
              {r.map((c, j) => <td key={j} className="p-2">{asText(c)}</td>)}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={headers.length} className="p-3 text-gray-500">Brak danych.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
