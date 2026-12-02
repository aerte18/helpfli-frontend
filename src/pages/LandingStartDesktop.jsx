import { Suspense, lazy } from "react";
import { Link } from "react-router-dom";
import { Search, Users, ShieldCheck, Briefcase, ClipboardList, Sparkles, MapPin, ChevronRight, Map, Zap, Star } from "lucide-react";
import PopularServices from "../components/PopularServices";
import SeasonalBanner from "../components/SeasonalBanner";
import TrustSignals from "../components/TrustSignals";

const HeroMapAI = lazy(() => import("../components/HeroMapAI"));
const Footer = lazy(() => import("../components/Footer"));
const FoundingProviderPopup = lazy(() => import("../components/FoundingProviderPopup"));
const SponsorAdBanner = lazy(() => import("../components/SponsorAdBanner"));
const FoundingProviderBanner = lazy(() => import("../components/FoundingProviderBanner"));
const LandingTopPromoCarousel = lazy(() => import("../components/LandingTopPromoCarousel"));
const FeaturedAnnouncements = lazy(() => import("../components/FeaturedAnnouncements"));

const HERO_QUICK_START = {
  client: {
    eyebrow: "Szybki start",
    lead: "Wybierz usługę i porównaj oferty w swojej okolicy.",
    emphasis: "Szybko, bezpiecznie, bez dzwonienia po znajomych.",
    steps: [
      { Icon: Search, title: "Opisz problem", text: "Usługa + krótki opis lub AI" },
      { Icon: Users, title: "Porównaj oferty", text: "Wykonawcy odpowiadają z wyceną" },
      { Icon: ShieldCheck, title: "Wybierz i zapłać", text: "Bezpiecznie przez Helpfli" },
    ],
  },
  provider: {
    eyebrow: "Start wykonawcy",
    lead: "Dołącz do sieci lokalnych specjalistów i odbieraj zapytania od klientów.",
    emphasis: "Zero opłat startowych — płacisz dopiero, gdy zarabiasz.",
    steps: [
      { Icon: Briefcase, title: "Uzupełnij profil", text: "Usługi, obszar i weryfikacja" },
      { Icon: ClipboardList, title: "Przeglądaj zlecenia", text: "Mapa i lista w Twojej okolicy" },
      { Icon: Sparkles, title: "Wyślij ofertę", text: "AI podpowie cenę i treść" },
    ],
  },
};

function LandingHappyUserFigure({ className = "", imageClassName = "" }) {
  return (
    <div className={`relative ${className}`.trim()}>
      <img
        src="/img/jak%20to%20dzia%C5%82a.png"
        alt="Jak działa Helpfli — od opisu problemu do wybranej oferty"
        className={`block w-full h-auto rounded-xl ${imageClassName}`.trim()}
      />
    </div>
  );
}

// Desktop layout restored from the pre-mobile-redesign landing.
// Routing, audience and AI state stay in the shared parent when resizing.
export default function LandingStartDesktop({ user, audience, providerMode, onAudienceChange: setAudience,
  onCreateOrder, onOpenAi, onOpenMap: goToProviderMap, onProviderDestination, onServicePick, hasSavedDraft, faqs }) {
  const quickStart = HERO_QUICK_START[providerMode ? "provider" : "client"];
  const goToOrder = source => providerMode ? onProviderDestination() : onCreateOrder(source);
  return <div data-testid="desktop-landing" className="min-h-screen relative" style={{ backgroundColor: 'var(--background)' }}>
      {/* Pastelowe plamy gradientowe w tle */}
      <div className="fixed inset-0 pointer-events-none -z-10">
        <div className="absolute top-[-200px] left-[-100px] w-[500px] h-[500px] rounded-full bg-[#A2B9FF] opacity-30 blur-[160px]" />
        <div className="absolute bottom-[-200px] right-[-100px] w-[500px] h-[500px] rounded-full bg-[#D4B3FF] opacity-30 blur-[160px]" />
      </div>

      {hasSavedDraft && !providerMode && (
        <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6 md:px-8">
          <div className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-950 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Masz zapisane zlecenie na tym urządzeniu</p>
              <p className="mt-0.5 text-xs text-indigo-800">Wróć do formularza i dokończ je bez wpisywania wszystkiego od nowa.</p>
            </div>
            <Link
              to="/create-order?resume=1&source=saved_draft"
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700"
            >
              Dokończ zlecenie
            </Link>
          </div>
        </div>
      )}

      {/* Kompaktowa karuzela promo (klient / wykonawca) — pod nagłówkiem, nad hero */}
      <Suspense fallback={<div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8 pt-3"><div className="aspect-[2172/724] w-full rounded-xl bg-slate-100 animate-pulse" /></div>}>
        <LandingTopPromoCarousel />
      </Suspense>

      {/* HERO */}
      <section className="pt-3 md:pt-4 pb-4 md:pb-6 bg-gradient-to-b from-background to-secondary/20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8">
          <div className="grid lg:grid-cols-2 gap-8 items-center">
            {/* Left: Text + primary actions */}
            <div className="min-w-0">
              {!user && (
                <div className="mb-3 inline-flex rounded-xl border p-1" style={{ borderColor: "var(--border)", backgroundColor: "var(--card)" }}>
                  <button
                    type="button"
                    aria-pressed={audience === "client"}
                    onClick={() => setAudience("client")}
                    className={`px-3 py-1.5 text-xs rounded-lg font-medium transition ${audience === "client" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
                  >
                    Szukam pomocy
                  </button>
                  <button
                    type="button"
                    aria-pressed={audience === "provider"}
                    onClick={() => setAudience("provider")}
                    className={`px-3 py-1.5 text-xs rounded-lg font-medium transition ${audience === "provider" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
                  >
                    Jestem wykonawcą
                  </button>
                </div>
              )}
              <h1 className="mb-3 text-[1.65rem] font-bold leading-tight tracking-tight sm:mb-4 sm:text-3xl md:text-4xl lg:text-5xl whitespace-pre-line" style={{ color: 'var(--foreground)' }}>
                {audience === "provider" ? "Pozyskuj zlecenia\nw swojej okolicy" : "Znajdź lokalnego fachowca\ni porównaj oferty"}
              </h1>

              <div
                key={quickStart.eyebrow}
                className="mb-3 sm:mb-6 overflow-hidden rounded-2xl border border-indigo-100/90 bg-indigo-50/60 px-3 py-2 sm:px-5 sm:py-5"
              >
                <p className="hidden sm:block text-[11px] font-semibold uppercase tracking-wider text-indigo-600 mb-2">
                  {quickStart.eyebrow}
                </p>
                <p className="text-sm sm:text-[15px] leading-relaxed text-slate-600">
                  {quickStart.lead}{" "}
                  <span className="font-semibold text-slate-900">{quickStart.emphasis}</span>
                </p>
                <ol className="hidden sm:grid mt-3 grid-cols-3 gap-1.5 divide-x divide-indigo-100/80 sm:mt-4 sm:gap-0">
                  {quickStart.steps.map((step, index) => {
                    const StepIcon = step.Icon;
                    return (
                      <li
                        key={step.title}
                        className="flex min-w-0 flex-col gap-1 px-1.5 first:pl-0 last:pr-0 sm:gap-2.5 sm:px-4"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm ring-1 ring-indigo-100 sm:h-10 sm:w-10 sm:rounded-xl">
                          <StepIcon className="h-4 w-4 text-indigo-600 sm:h-[18px] sm:w-[18px]" aria-hidden />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[9px] font-semibold uppercase tracking-wide text-indigo-600/90 sm:text-[11px]">
                            Krok {index + 1}
                          </p>
                          <p className="mt-0.5 text-[11px] font-semibold leading-tight text-slate-900 sm:text-sm sm:leading-snug">
                            {step.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-500 sm:mt-1 sm:text-xs sm:leading-relaxed">
                            {step.text}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="flex flex-col gap-3 md:flex-row md:items-stretch md:gap-3 lg:max-w-2xl">
                <button
                  type="button"
                  onClick={() => providerMode ? onProviderDestination() : onCreateOrder("landing_hero")}
                  className="btn-helpfli-primary w-full min-h-[52px] rounded-2xl px-4 py-3.5 text-left shadow-md shadow-indigo-900/10 active:scale-[0.99] transition-transform md:flex-1 !inline-flex !items-center !justify-between gap-3"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
                      <MapPin className="h-5 w-5 shrink-0" aria-hidden />
                    </span>
                    <span className="min-w-0 text-[15px] font-semibold leading-tight">
                      {user?.role === "provider" || audience === "provider" ? "Przejdź do zleceń" : "Dodaj zlecenie bezpłatnie"}
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 opacity-85" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={onOpenAi}
                  className="btn-helpfli-secondary w-full min-h-[52px] rounded-2xl px-4 py-3.5 text-left active:scale-[0.99] transition-transform md:flex-1 !inline-flex !items-center !justify-between gap-3"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                      style={{ backgroundColor: 'oklch(0.92 0.05 240)' }}
                    >
                      <Sparkles className="h-5 w-5 shrink-0 text-indigo-600" aria-hidden />
                    </span>
                    <span className="min-w-0 text-[15px] font-semibold leading-tight" style={{ color: 'var(--foreground)' }}>
                      {user?.role === "provider" || audience === "provider" ? "Zapytaj Asystenta AI" : "Opisz problem z AI"}
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 opacity-45" style={{ color: 'var(--muted-foreground)' }} aria-hidden />
                </button>
              </div>
              {user?.role !== "provider" && audience !== "provider" && (
                <button
                  type="button"
                  onClick={goToProviderMap}
                  className="mt-3 flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-white/80 px-4 py-3 text-left shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50/70 active:scale-[0.99] lg:max-w-2xl"
                  aria-label="Najpierw zobacz mapę wykonawców"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                      <Map className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-900">Najpierw zobacz mapę wykonawców</span>
                      <span className="mt-0.5 block text-xs text-slate-600">Sprawdź, kto oferuje pomoc w Twojej okolicy</span>
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-indigo-500" aria-hidden />
                </button>
              )}
            </div>

            {/* Right: Map Image */}
            <Suspense fallback={<div className="w-full h-[260px] rounded-3xl bg-slate-100 animate-pulse" />}>
              <HeroMapAI />
            </Suspense>
          </div>

        </div>
      </section>

      <div className="mx-auto w-full max-w-7xl px-4 pb-2 sm:px-6 md:px-8">
        <TrustSignals compact />
      </div>

      <div className="flex flex-col">
      {/* Popularne usługi */}
      <section className="order-1 pt-6 md:pt-8 pb-2 md:pb-3 md:order-none">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8">
          <div className="rounded-xl p-4 sm:p-6 md:p-8" style={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderWidth: '1px' }}>
            <PopularServices
              onPick={(payload, active) => { if (active) onServicePick(payload); }}
            />
          </div>
        </div>
      </section>

      {/* Dlaczego Helpfli — szczegóły platformy */}
      <section className="order-2 py-6 md:py-8 md:order-none" id="platforma-szczegoly">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8">
          <div
            className="rounded-xl p-4 sm:p-6 md:p-8"
            style={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderWidth: '1px' }}
          >
          <div className="grid lg:grid-cols-2 gap-6 lg:gap-8 items-start">
            {/* Obraz — tylko desktop (obok „Dlaczego…”); na mobile obraz jest przy krokach 1–3 */}
            <div className="hidden lg:block self-start w-full min-w-0">
              <LandingHappyUserFigure
                className="w-full"
                imageClassName="object-contain object-center"
              />
            </div>

            <div className="space-y-6 md:space-y-8 min-w-0">
              {/* Dlaczego Helpfli */}
              <div>
                <h2 className="text-xl md:text-2xl font-bold mb-3" style={{ color: 'var(--foreground)' }}>Dlaczego Helpfli?</h2>
                <p className="text-sm md:text-base mb-4 md:mb-6" style={{ color: 'var(--muted-foreground)' }}>
                  Znajdź sprawdzoną pomoc w swojej okolicy w kilka minut. Bezpieczne rozliczenia i ochrona płatności.
                </p>
                <div className="flex sm:grid sm:grid-cols-2 gap-3 overflow-x-auto sm:overflow-visible -mx-4 px-4 sm:mx-0 sm:px-0 pb-1 snap-x snap-mandatory scrollbar-hide touch-pan-x [-webkit-overflow-scrolling:touch]">
                  <div className="shrink-0 w-[min(220px,78vw)] sm:w-auto snap-start p-2.5 sm:p-3 rounded-lg" style={{ backgroundColor: 'var(--background)', borderColor: 'var(--border)', borderWidth: '1px' }}>
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl flex items-center justify-center mb-2 sm:mb-3" style={{ backgroundColor: 'oklch(0.65 0.08 264)' }}>
                      <Zap className="w-5 h-5 sm:w-6 sm:h-6" style={{ color: 'white' }} fill="white" />
                    </div>
                    <h3 className="font-semibold text-xs sm:text-sm mb-0.5 sm:mb-1 leading-tight" style={{ color: 'var(--foreground)' }}>Szybkość</h3>
                    <p className="text-[11px] sm:text-xs md:text-sm leading-snug line-clamp-3" style={{ color: 'var(--muted-foreground)' }}>Znajdziesz pomoc w kilka minut</p>
                  </div>
                  <div className="shrink-0 w-[min(220px,78vw)] sm:w-auto snap-start p-2.5 sm:p-3 rounded-lg" style={{ backgroundColor: 'var(--background)', borderColor: 'var(--border)', borderWidth: '1px' }}>
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl flex items-center justify-center mb-2 sm:mb-3" style={{ backgroundColor: 'oklch(0.65 0.08 264)' }}>
                      <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6" style={{ color: 'white' }} fill="white" />
                    </div>
                    <h3 className="font-semibold text-xs sm:text-sm mb-0.5 sm:mb-1 leading-tight" style={{ color: 'var(--foreground)' }}>Gwarancja Helpfli</h3>
                    <p className="text-[11px] sm:text-xs md:text-sm leading-snug line-clamp-3" style={{ color: 'var(--muted-foreground)' }}>Ochrona płatności i bezpieczne rozliczenia</p>
                  </div>
                  <div className="shrink-0 w-[min(220px,78vw)] sm:w-auto snap-start p-2.5 sm:p-3 rounded-lg" style={{ backgroundColor: 'var(--background)', borderColor: 'var(--border)', borderWidth: '1px' }}>
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl flex items-center justify-center mb-2 sm:mb-3" style={{ backgroundColor: 'oklch(0.65 0.08 264)' }}>
                      <Sparkles className="w-5 h-5 sm:w-6 sm:h-6" style={{ color: 'white' }} fill="white" />
                    </div>
                    <h3 className="font-semibold text-xs sm:text-sm mb-0.5 sm:mb-1 leading-tight" style={{ color: 'var(--foreground)' }}>Asystent AI</h3>
                    <p className="text-[11px] sm:text-xs md:text-sm leading-snug line-clamp-3" style={{ color: 'var(--muted-foreground)' }}>Inteligentny asystent pomoże</p>
                  </div>
                  <div className="shrink-0 w-[min(220px,78vw)] sm:w-auto snap-start p-2.5 sm:p-3 rounded-lg" style={{ backgroundColor: 'var(--background)', borderColor: 'var(--border)', borderWidth: '1px' }}>
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl flex items-center justify-center mb-2 sm:mb-3" style={{ backgroundColor: 'oklch(0.65 0.08 264)' }}>
                      <Star className="w-5 h-5 sm:w-6 sm:h-6" style={{ color: 'white' }} fill="white" />
                    </div>
                    <h3 className="font-semibold text-xs sm:text-sm mb-0.5 sm:mb-1 leading-tight" style={{ color: 'var(--foreground)' }}>Zweryfikowani wykonawcy</h3>
                    <p className="text-[11px] sm:text-xs md:text-sm leading-snug line-clamp-3" style={{ color: 'var(--muted-foreground)' }}>KYC i opinie klientów</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => goToOrder("landing_trust")}
                  className="btn-helpfli-primary mt-4 w-full px-6 py-3 sm:w-auto"
                >
                  Zacznij teraz
                </button>
              </div>

              <div className="mt-6 lg:hidden">
                <LandingHappyUserFigure
                  className="w-full max-w-md mx-auto"
                  imageClassName="object-contain object-center"
                />
              </div>
            </div>
          </div>
          </div>
        </div>
      </section>

      {/* Banner reklamowy */}
      <section className="order-3 py-6 md:py-8 md:order-none">
        <div className="mx-auto max-w-7xl px-6 md:px-8">
          <Suspense fallback={null}>
            <SponsorAdBanner
              position="banner"
              page="landing_page_banner"
              limit={3}
            />
          </Suspense>
        </div>
      </section>

      {/* Baner sezonowy — ciaśniejszy wrapper na mobile (aplikacyjny panel) */}
      <section className="order-4 pt-1 pb-4 md:pt-3 md:pb-8 md:order-none">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8">
          <div
            className="rounded-2xl border p-3 sm:p-4 md:p-8 md:rounded-xl"
            style={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderWidth: '1px' }}
          >
            <SeasonalBanner />
          </div>
        </div>
      </section>

      {/* Program Founding Provider + CTA wykonawcy */}
      <section className="order-5 py-4 md:py-8 md:order-none">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8 space-y-4">
          <Suspense fallback={null}>
            <FoundingProviderBanner variant="marketing" />
          </Suspense>
        </div>
      </section>

      {/* Featured Announcements */}
      <div className="order-6 md:order-none">
        <Suspense fallback={null}>
          <FeaturedAnnouncements />
        </Suspense>
      </div>

      {/* Mini FAQ */}
      <section id="faq" className="order-7 py-6 md:py-8 md:order-none">
        <div className="mx-auto max-w-7xl px-6 md:px-8">
          <div className="rounded-xl p-6 md:p-8" style={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderWidth: '1px' }}>
            <div className="text-center mb-8">
              <h2 className="text-xl md:text-2xl font-bold mb-2" style={{ color: 'var(--foreground)' }}>Najczęściej zadawane pytania</h2>
              <p className="text-sm md:text-base max-w-2xl mx-auto" style={{ color: 'var(--muted-foreground)' }}>
                Odpowiedzi na najważniejsze pytania dotyczące naszej platformy
              </p>
            </div>
            <div className="space-y-4">
              {faqs.map((item) => (
                <details key={item.question} className="rounded-lg p-4" style={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderWidth: '1px' }}>
                  <summary className="cursor-pointer font-medium" style={{ color: 'var(--foreground)' }}>{item.question}</summary>
                  <p className="mt-2 text-sm" style={{ color: 'var(--muted-foreground)' }}>{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
      </div>


    <Suspense fallback={null}><Footer /></Suspense>
    <Suspense fallback={null}><FoundingProviderPopup /></Suspense>
  </div>;
}
