import { useEffect, useState, Suspense, lazy } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Map, MapPin, Sparkles, Briefcase, ChevronRight, ChevronDown } from "lucide-react";
import { absoluteUrl, SITE_URL } from "../utils/siteUrl";
import PopularServices from "../components/PopularServices";
import SeasonalBanner from "../components/SeasonalBanner";
import { CATEGORY_ICONS } from "../components/icons/HelpfliCategoryIcons";
import { useAuth } from "../context/AuthContext";
import { EVENT_TYPES, useTelemetry } from "../hooks/useTelemetry";
import { loadOrderDraft } from "../utils/orderDraft";
import { openHowItWorksModal } from "../utils/openHowItWorksModal";
import { useBreakpointMd } from "../hooks/useBreakpointMd";
const UnifiedAIConcierge = lazy(() => import("../components/ai/UnifiedAIConcierge"));
const Footer = lazy(() => import("../components/Footer"));
const LandingStartDesktop = lazy(() => import("./LandingStartDesktop"));

const POPULAR = [
  { key: "hydraulika", label: "Hydraulik", icon: CATEGORY_ICONS.hydraulika, serviceSlug: "hydraulika" },
  { key: "elektryka", label: "Elektryk", icon: CATEGORY_ICONS.elektryka, serviceSlug: "elektryka" },
  { key: "sprzatanie", label: "Sprzątanie", icon: CATEGORY_ICONS.sprzatanie, serviceSlug: "sprzatanie" },
  { key: "agd_rtv", label: "AGD i RTV", icon: CATEGORY_ICONS.agd_rtv, serviceSlug: "agd-rtv" },
  { key: "stol_montaz", label: "Montaż mebli", icon: CATEGORY_ICONS.stol_montaz, serviceSlug: "stolarstwo" },
  { key: "remont", label: "Remonty", icon: CATEGORY_ICONS.remont, serviceSlug: "remont-wykonczenia" },
];
const CLIENT_FAQS = [
  { question: "Czy muszę zakładać konto, żeby korzystać?", answer: "Mapę i Asystenta AI możesz sprawdzić bez logowania. Formularz zlecenia też wypełnisz jako gość; konto potwierdzasz dopiero przy wysłaniu." },
  { question: "Czy dodanie zlecenia jest bezpłatne?", answer: "Tak. Dodanie zlecenia i porównanie otrzymanych ofert jest bezpłatne i nie zobowiązuje do wyboru wykonawcy." },
  { question: "Czym różnią się firmy z Helpfli i wyniki zewnętrzne?", answer: "Profile Helpfli mogą otrzymywać zapytania przez platformę. Firmy zewnętrzne są osobno oznaczone, nie są zweryfikowane przez Helpfli i kontaktujesz się z nimi samodzielnie." },
  { question: "Jak ustalam termin i płatność?", answer: "Termin, cenę i zakres potwierdzasz z wykonawcą. Warunki płatności przez platformę oraz poza nią, a także zasady reklamacji znajdziesz w centrum pomocy i regulaminie." },
];
const PROVIDER_FAQS = [
  { question: "Jak zacząć jako wykonawca?", answer: "Załóż konto wykonawcy, uzupełnij profil, usługi i obszar działania. Następnie przeglądaj zlecenia i wysyłaj dopasowane oferty." },
  { question: "Gdzie sprawdzę opłaty?", answer: "Aktualne pakiety, prowizje i warunki rozliczeń znajdziesz w cenniku i regulaminie. Sprawdź je przed wyborem pakietu lub przyjęciem zlecenia." },
  { question: "Czy AI wysyła oferty za mnie?", answer: "Asystent pomaga przygotować treść i wycenę. To Ty sprawdzasz warunki i decydujesz o wysłaniu oferty." },
  { question: "Co widzi klient w moim profilu?", answer: "Informacje o usługach, realizacjach, opiniach i statusie weryfikacji. Promocja profilu i weryfikacja są oznaczane osobno." },
];
const STEPS = {
  client: ["Opisz potrzebę lub wybierz usługę.", "Porównaj profile i otrzymane oferty.", "Potwierdź z wykonawcą zakres, termin i cenę."],
  provider: ["Uzupełnij profil, usługi i obszar działania.", "Znajdź pasujące zlecenie i przygotuj ofertę.", "Ustal warunki z klientem i zrealizuj usługę."],
};

function ActionCard({ Icon, lines, caption, label, onClick, variant = "map" }) {
  const primary = variant === "primary";
  return <button type="button" aria-label={label} onClick={onClick}
    className={`flex min-h-[148px] min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border px-1.5 py-3 text-center transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 sm:min-h-[185px] sm:px-5 sm:py-6 ${primary ? 'border-blue-900 bg-blue-900 text-white shadow-sm' : variant === 'ai' ? 'border-indigo-100 bg-indigo-50 text-slate-950' : 'border-indigo-200 bg-white text-slate-950'}`}>
    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl sm:h-14 sm:w-14 ${primary ? 'bg-white/15' : variant === 'ai' ? 'bg-sky-100 text-indigo-600' : 'bg-indigo-100 text-indigo-600'}`}>
      <Icon className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden />
    </span>
    <span className="text-[13px] font-semibold leading-snug min-[360px]:text-[15px] sm:text-lg">{lines.map(line => <span className="block" key={line}>{line}</span>)}</span>
    <span aria-hidden={!caption} className={`min-h-[16px] rounded-full px-2 py-0.5 text-[10px] font-medium min-[360px]:text-[11px] sm:text-xs ${caption ? 'bg-white/15' : ''}`}>{caption || '\u00a0'}</span>
  </button>;
}

export default function LandingStart() {
  const nav = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const desktop = useBreakpointMd();
  const { track } = useTelemetry();
  const [audience, setAudience] = useState(user?.role === "provider" ? "provider" : "client");
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMounted, setAiMounted] = useState(false);
  const [hasSavedDraft, setHasSavedDraft] = useState(() => Boolean(loadOrderDraft()));
  const providerMode = user?.role === "provider" || (!user && audience === "provider");
  const mode = providerMode ? "provider" : "client";
  const faqs = providerMode ? PROVIDER_FAQS : CLIENT_FAQS;

  useEffect(() => {
    const sync = () => setHasSavedDraft(Boolean(loadOrderDraft()));
    window.addEventListener("helpfli-order-draft-changed", sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("helpfli-order-draft-changed", sync); window.removeEventListener("storage", sync); };
  }, []);
  useEffect(() => { setAudience(user?.role === "provider" ? "provider" : "client"); }, [user?.role]);
  useEffect(() => {
    if (location.hash !== "#jak-to-dziala") return undefined;
    const timer = setTimeout(() => openHowItWorksModal(mode), 150);
    return () => clearTimeout(timer);
  }, [location.hash, mode]);

  const providerDestination = (next = "/provider-home") => {
    if (user?.role === "provider") nav(next);
    else if (user) nav('/cooperation');
    else nav(`/register?role=provider&next=${encodeURIComponent(next)}`);
  };
  const openAi = () => {
    if (providerMode) {
      if (user?.role === "provider") window.dispatchEvent(new CustomEvent("openProviderAi", { detail: { prefill: "Pomóż mi przygotować lepszą ofertę." } }));
      else providerDestination();
      return;
    }
    setAiMounted(true); setAiOpen(true);
  };
  const createOrder = (source = "landing_hero") => {
    track(EVENT_TYPES.QUOTE_REQUEST, { source });
    track(EVENT_TYPES.ORDER_CTA_CLICK, { source });
    nav(`/create-order?source=${encodeURIComponent(source)}`);
  };
  const openMap = () => {
    track(EVENT_TYPES.MAP_OPEN, { source: "landing_map" });
    nav("/home?view=map&source=landing_map");
  };
  const pickService = item => {
    const slug = item?.slug || item?.parentSlug || item?.label;
    if (!slug) return;
    track(EVENT_TYPES.CATEGORY_SELECTED, { source: 'landing_popular', service: slug });
    nav(`/home?${desktop ? '' : 'view=map&'}service=${encodeURIComponent(slug)}`);
  };

  return <div className="min-h-screen bg-slate-50/50" data-testid={desktop ? 'responsive-landing' : 'simple-landing'} data-landing-layout={desktop ? 'desktop' : 'mobile'}>
    <Helmet>
      <title>Fachowcy i usługi lokalne w Twojej okolicy | Helpfli</title>
      <meta name="description" content="Znajdź lokalnego fachowca. Dodaj zlecenie bezpłatnie, skorzystaj z AI lub sprawdź wykonawców na mapie Helpfli." />
      <link rel="canonical" href={absoluteUrl('/')} />
      <meta property="og:title" content="Fachowcy i usługi lokalne w Twojej okolicy | Helpfli" />
      <meta property="og:description" content="Dodaj zlecenie bezpłatnie, zapytaj AI lub znajdź wykonawcę na mapie." />
      <meta property="og:type" content="website" />
      <meta property="og:url" content={absoluteUrl('/')} />
      <meta property="og:site_name" content="Helpfli" />
      <meta property="og:locale" content="pl_PL" />
      <meta property="og:image" content={absoluteUrl('/img/landing%20front.webp')} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content="Fachowcy i usługi lokalne w Twojej okolicy | Helpfli" />
      <meta name="twitter:description" content="Dodaj zlecenie bezpłatnie, zapytaj AI lub znajdź wykonawcę na mapie." />
      <meta name="twitter:image" content={absoluteUrl('/img/landing%20front.webp')} />
      <script type="application/ld+json">{JSON.stringify({ '@context': 'https://schema.org', '@graph': [
        { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: 'Helpfli', url: SITE_URL, inLanguage: 'pl-PL', description: 'Marketplace usług lokalnych — hydraulik, elektryk, remont, AGD i więcej.', potentialAction: { '@type': 'SearchAction', target: `${SITE_URL}/home?search={search_term_string}`, 'query-input': 'required name=search_term_string' } },
        { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: 'Helpfli', url: SITE_URL, logo: `${SITE_URL}/icons/icon-192x192.png` },
        { '@type': 'FAQPage', mainEntity: faqs.map(item => ({ '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answer } })) },
      ] })}</script>
    </Helmet>

    {desktop ? <Suspense fallback={<div role="status" className="min-h-[400px] p-8 text-center text-sm text-slate-500">Wczytuję stronę…</div>}>
      <LandingStartDesktop user={user} audience={audience} providerMode={providerMode} onAudienceChange={setAudience}
        onCreateOrder={createOrder} onOpenAi={openAi} onOpenMap={openMap} onProviderDestination={providerDestination}
        onServicePick={pickService} hasSavedDraft={hasSavedDraft} faqs={faqs} />
    </Suspense> : <>
    <div className="mx-auto max-w-3xl px-4 pb-10 pt-5 sm:px-6 sm:pb-14 sm:pt-8">
      {hasSavedDraft && !providerMode && <aside className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs text-indigo-950" aria-label="Zapisane zlecenie">
        <p>Masz zapisane zlecenie na tym urządzeniu.</p>
        <Link className="inline-flex min-h-[44px] items-center font-semibold underline" to="/create-order?resume=1&source=saved_draft">Dokończ zlecenie</Link>
      </aside>}
      <section aria-labelledby="landing-title">
        {!user && <div className="mb-5 flex justify-center sm:mb-7">
          <div className="grid max-w-full grid-cols-2 rounded-full border border-slate-200 bg-white p-1" role="group" aria-label="Dla kogo szukasz?">
            {[['client', 'Szukam pomocy'], ['provider', 'Jestem wykonawcą']].map(([value, label]) => <button key={value} type="button" aria-pressed={audience === value} onClick={() => setAudience(value)}
              className={`min-h-[40px] rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 min-[360px]:px-4 min-[360px]:text-sm ${audience === value ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{label}</button>)}
          </div>
        </div>}
        <h1 id="landing-title" className="text-center text-[30px] font-bold leading-[1.13] tracking-tight text-slate-950 min-[390px]:text-[34px] sm:text-5xl">
          {providerMode ? <>Pozyskuj <span className="text-indigo-600">zlecenia</span><br />w swojej okolicy.</> : <>Znajdź <span className="text-indigo-600">pomoc</span><br />blisko Ciebie.</>}
        </h1>
        <div className="mt-6 grid grid-cols-3 items-stretch gap-2 sm:mt-8 sm:gap-4" data-testid="landing-actions">
          <ActionCard Icon={MapPin} variant="primary" lines={providerMode ? ['Znajdź', 'zlecenia'] : ['Dodaj', 'zlecenie']} caption={providerMode ? undefined : 'Bezpłatnie'} label={providerMode ? 'Przejdź do zleceń' : 'Dodaj zlecenie bezpłatnie'} onClick={providerMode ? () => providerDestination() : () => createOrder()} />
          <ActionCard Icon={Sparkles} variant="ai" lines={providerMode ? ['Zapytaj', 'AI'] : ['Rozwiąż', 'z AI']} label={providerMode ? 'Zapytaj Asystenta AI' : 'Rozwiąż z AI'} onClick={openAi} />
          <ActionCard Icon={providerMode ? Briefcase : Map} lines={providerMode ? ['Uzupełnij', 'profil'] : ['Znajdź', 'na mapie']} label={providerMode ? 'Uzupełnij profil wykonawcy' : 'Znajdź na mapie wykonawców'} onClick={providerMode ? () => providerDestination('/account?tab=profile') : openMap} />
        </div>
        <p className="mt-4 text-center text-xs leading-relaxed text-slate-600 sm:text-sm">{providerMode ? user?.role === 'provider' ? 'Przeglądaj zlecenia i przygotowuj oferty.' : 'Konto wykonawcy otwiera dostęp do zleceń i AI.' : 'Mapę i AI sprawdzisz bez konta.'}</p>
      </section>

      {!providerMode && <div className="mt-8 space-y-8 sm:mt-10 sm:space-y-10">
        <PopularServices compact services={POPULAR} onPick={(item, active) => {
          if (active) pickService(item);
        }} />
        <SeasonalBanner compact />
      </div>}

      <button type="button" onClick={() => providerDestination()} className="mt-8 flex min-h-[72px] w-full items-center gap-3 rounded-2xl bg-sky-50 px-4 py-3 text-left transition hover:bg-sky-100 sm:mt-10 sm:px-6">
        <Briefcase className="h-7 w-7 shrink-0 text-blue-900" aria-hidden />
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-950">{providerMode ? 'Gotowy na nowe zlecenia?' : 'Jesteś wykonawcą?'}</span>
          <span className="mt-0.5 block text-sm font-medium text-indigo-600">{user?.role === 'provider' ? 'Przejdź do swojego panelu' : 'Dołącz do Helpfli'}</span></span>
        <ChevronRight className="h-5 w-5 shrink-0 text-indigo-600" aria-hidden />
      </button>

      <section className="mt-6 space-y-3 sm:mt-8" aria-label="Informacje o Helpfli">
        <details className="group rounded-2xl border border-slate-200 bg-white" id="jak-to-dziala">
          <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold text-slate-950 [&::-webkit-details-marker]:hidden">Jak to działa<ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
          <div className="border-t border-slate-100 px-4 pb-4 pt-3 text-sm text-slate-600">
            <ol className="list-inside list-decimal space-y-2">{STEPS[mode].map(step => <li key={step}>{step}</li>)}</ol>
            <button type="button" onClick={() => openHowItWorksModal(mode)} className="mt-2 inline-flex min-h-[44px] items-center font-medium text-indigo-700 underline">Zobacz pełną instrukcję</button>
          </div>
        </details>
        <details className="group rounded-2xl border border-slate-200 bg-white" id="faq">
          <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold text-slate-950 [&::-webkit-details-marker]:hidden">Najczęściej zadawane pytania<ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
          <div className="space-y-3 border-t border-slate-100 p-4">{faqs.map(item => <details key={item.question} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
            <summary className="min-h-[44px] cursor-pointer py-2 text-sm font-medium text-slate-900">{item.question}</summary>
            <p className="pb-2 text-sm leading-relaxed text-slate-600">{item.answer}</p>
          </details>)}</div>
        </details>
      </section>
    </div>
    <Suspense fallback={null}><Footer compact /></Suspense>
    </>}
    {aiMounted && <Suspense fallback={aiOpen ? <p role="status" className="fixed inset-x-4 bottom-6 z-50 rounded-xl border bg-white p-4 text-sm shadow">Wczytuję Asystenta AI…</p> : null}>
      <UnifiedAIConcierge mode="modal" open={aiOpen} onClose={() => setAiOpen(false)} seedQuery="" />
    </Suspense>}
  </div>;
}
