import { apiUrl } from "@/lib/apiUrl";
import { useEffect, useMemo, useState, useCallback, useRef, useReducer } from "react";
import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
import { useTelemetry } from "../hooks/useTelemetry";
import ServiceCategoryDropdown from "../components/ServiceCategoryDropdown";
import MapViewEnhanced from "../components/MapViewEnhanced";
import TopProviders from "../components/TopProviders";
import MiniFAQ from "../components/MiniFAQ";
import CompareBar from "../components/CompareBar";
import CompareModal from "../components/CompareModal";
import ResultsToolbar from "../components/ResultsToolbar";
import AdvancedFilters from "../components/AdvancedFilters";
import Footer from "../components/Footer";
import FoundingProviderPopup from "../components/FoundingProviderPopup";
import PopularServices from "../components/PopularServices";
import UnifiedAIConcierge from "../components/ai/UnifiedAIConcierge";
import ProviderPreview from "../components/ProviderPreview";
import { useAuth } from "../context/AuthContext";
import WelcomeCreditBanner from "../components/WelcomeCreditBanner";
import useCompare from "../hooks/useCompare";
import SEOHead from "../components/SEOHead";
import { MapPin, SlidersHorizontal } from "lucide-react";
import MobileViewModeToggle from "../components/ui/MobileViewModeToggle";
import MarketplaceResultsLayout from '../components/MarketplaceResultsLayout';
import LocationPicker from '../components/discovery/LocationPicker';
import { useMarketplaceExternalSearch } from '../hooks/useMarketplaceExternalSearch';
import { postDiscovery } from '../lib/discoveryApi';
import { isVerifiedProvider, isPromotedProvider, isPolishPoint, pointInSearchArea, placesRequestKey, externalMapNotice, mergePlacesUi } from '../utils/marketplaceSearch';
import { createMarketplaceArea, marketplaceAreaReducer, hasPendingMarketplaceArea } from '../utils/marketplaceArea';
import MarketplaceAreaPrompt from '../components/MarketplaceAreaPrompt';
import { readMarketplaceState, writeMarketplaceState, serviceDisplayName } from '../utils/marketplaceState';

const MOBILE_VIEW_STORAGE_KEY = "quicksy_home_mobile_view_mode";

function normalizeMobileViewMode(value) {
  return value === "list" || value === "map" ? value : null;
}

// Dane z backendu /api/search – fetchowane w useEffect poniżej
// Tylko import.meta.env.DEV: przykładowi wykonawcy, gdy API zwróci pustą listę (bez ścisłych filtrów)
const DEMO_PROVIDERS = [
  {
    id: "demo-1",
    name: "Wykonawca A",
    rating: 4.8,
    distanceKm: 2.1,
    priceFrom: 120,
    priceTo: 180,
    level: "pro",
    verified: true,
    lat: 52.2297,
    lng: 21.0122,
    avatarUrl: "",
    service: "Hydraulik",
    provider_status: { isOnline: true },
    promo: {},
    bio: "Hydraulik 10+ lat doświadczenia. Szybkie naprawy.",
    online: true,
    b2b: true,
  },
  {
    id: "demo-2",
    name: "Anna Nowak",
    rating: 4.6,
    distanceKm: 5.3,
    priceFrom: 90,
    priceTo: 140,
    level: "standard",
    verified: false,
    lat: 52.235,
    lng: 21.02,
    avatarUrl: "",
    service: "Elektryk",
    provider_status: { isOnline: false },
    promo: {},
    bio: "Elektryk. Montaże i naprawy.",
    online: false,
    b2b: false,
  },
  {
    id: "demo-3",
    name: "Piotr Wiśniewski",
    rating: 4.5,
    distanceKm: 7.8,
    priceFrom: 80,
    priceTo: 120,
    level: "basic",
    verified: true,
    lat: 52.24,
    lng: 21.0,
    avatarUrl: "",
    service: "Złota rączka",
    provider_status: { status: "offline" },
    promo: {},
    bio: "Drobne naprawy domowe.",
    online: true,
    b2b: true,
  },
];

export default function Home() {
  return <MarketplaceHome />;
}
function MarketplaceHome() {
  const route = useLocation();
  const incomingIntent = route.state?.marketplaceIntent || route.state?.discovery;
  const initialSearch = useRef(readMarketplaceState(route.search)).current;
  const initialIntent = useRef(incomingIntent || initialSearch.intent).current;
  const handledIntent = useRef(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(initialSearch.filters);
  const { trackSearch, trackFilterApplied, trackCategorySelected, trackProviderView, trackProviderCompare, trackClientApiError } = useTelemetry();
  const [quick, setQuick] = useState(null);
  const [providers, setProviders] = useState([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [providerPreview, setProviderPreview] = useState({ open: false, providerId: null });
  const [verifiedOnly, setVerifiedOnly] = useState(initialSearch.verifiedOnly);
  const [proOnly, setProOnly] = useState(initialSearch.proOnly);
  const [sortBy, setSortBy] = useState(initialSearch.sortBy);
  const [aiConciergeOpen, setAiConciergeOpen] = useState(false);
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState(
    () => initialSearch.viewMode
  );
  const [showAllProviders, setShowAllProviders] = useState(false);
  const [selectedServices, setSelectedServices] = useState(initialSearch.services.map(serviceDisplayName));
  const [selectedServiceSlugs, setSelectedServiceSlugs] = useState(initialSearch.services);
  const [activeFilters, setActiveFilters] = useState([]);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [clearCategoryTrigger, setClearCategoryTrigger] = useState(0);
  const [area, dispatchArea] = useReducer(marketplaceAreaReducer, initialIntent, createMarketplaceArea);
  const maxDistance = area.draft.radiusKm, appliedDistance = area.applied.radiusKm;
  const userLocation = area.draft.center, searchLocation = area.applied.center;
  const mapBbox = area.applied.bbox, townRecord = area.draft.location;
  const areaPending = hasPendingMarketplaceArea(area);
  useEffect(() => {
    document.body.classList.toggle('qs-map-area-pending', areaPending && viewMode !== 'list');
    return () => document.body.classList.remove('qs-map-area-pending');
  }, [areaPending, viewMode]);
  const setMaxDistance = useCallback(radiusKm => dispatchArea({ type: 'radius', radiusKm }), []);
  const applySearchArea = useCallback(() => dispatchArea({ type: 'apply' }), []);
  const locationAttempt = useRef(0);
  const [townQuery, setTownQuery] = useState(initialIntent.city || '');
  const [selectedExternalId, setSelectedExternalId] = useState(null);
  const [externalUi, setExternalUi] = useState(null);
  const observedSearch = useRef(route.search), writtenSearch = useRef(null), skipUrlWrite = useRef(false);
  useEffect(() => {
    if (observedSearch.current === route.search) return;
    observedSearch.current = route.search;
    if (writtenSearch.current === route.search) return;
    const restored = readMarketplaceState(route.search);
    skipUrlWrite.current = true;
    setFilters(restored.filters); setVerifiedOnly(restored.verifiedOnly); setProOnly(restored.proOnly); setSortBy(restored.sortBy);
    setViewMode(restored.viewMode); setSelectedServiceSlugs(restored.services); setSelectedServices(restored.services.map(serviceDisplayName));
    setTownQuery(restored.intent.city); dispatchArea({ type: 'restore', intent: restored.intent });
  }, [route.search]);
  useEffect(() => {
    if (skipUrlWrite.current) { skipUrlWrite.current = false; return; }
    const next = writeMarketplaceState(route.search, { services: selectedServiceSlugs, filters, area: area.applied, viewMode, verifiedOnly, proOnly, sortBy });
    const encoded = next.toString();
    if (encoded !== new URLSearchParams(route.search).toString()) { writtenSearch.current = `?${encoded}`; setSearchParams(next, { replace: true, state: route.state }); }
  }, [selectedServiceSlugs, filters, area.applied, viewMode, verifiedOnly, proOnly, sortBy, route.search, setSearchParams]);

  // Aktualizuj activeFilters gdy zmieniają się filtry
  useEffect(() => {
    const newActiveFilters = [];
    
    if (verifiedOnly) newActiveFilters.push('Zweryfikowani');
    if (proOnly) newActiveFilters.push('PRO');
    if (filters.search) newActiveFilters.push(`"${filters.search}"`);
    if (filters.level && filters.level !== 'any') newActiveFilters.push(filters.level);
    if (filters.minRating) newActiveFilters.push(`Ocena ≥ ${filters.minRating}`);
    if (appliedDistance !== 20) {
      newActiveFilters.push(`Promień ${appliedDistance} km`);
    }
    if (filters.budgetMin || filters.budgetMax) {
      const min = filters.budgetMin || 0;
      const max = filters.budgetMax || '∞';
      newActiveFilters.push(`Budżet: ${min}-${max} zł`);
    }
    
    // Dodaj wybrane usługi
    selectedServices.forEach(service => {
      if (!newActiveFilters.includes(service)) {
        newActiveFilters.push(service);
      }
    });
    
    setActiveFilters(newActiveFilters);
  }, [verifiedOnly, proOnly, filters, selectedServices, viewMode, appliedDistance]);
  const [locationError, setLocationError] = useState(null);
  // Przesunięcie/zoom i suwak zmieniają jedynie szkic. Zapytania używają area.applied.
  const [mapLoading, setMapLoading] = useState(false);
  const { user } = useAuth();
  const compare = useCompare();

  const toggleCompare = useCallback(
    (p) => {
      compare.toggle(p);
      if (p?.id) trackProviderCompare([p.id]);
    },
    [compare, trackProviderCompare]
  );

  const handleCategorySelect = useCallback(
    (sel) => {
      setSelectedServices((prev) => Array.from(new Set([...(prev || []), sel.subcategory])));
      const slug = sel.subcategorySlug || sel.categorySlug;
      if (slug) {
        setSelectedServiceSlugs((prev) => Array.from(new Set([...(prev || []), String(slug)])));
        trackCategorySelected(slug, sel.subcategory || sel.categoryName || sel.category);
      }
    },
    [trackCategorySelected]
  );

  // Bez fikcyjnej lokalizacji, jeśli GPS odmówi.
  const profileCoords = userLocation;

  const handleMapAreaSearch = useCallback((vp) => {
    if (!vp?.bbox || !vp.isUserInteraction) return;
    dispatchArea({ type: 'viewport', viewport: vp });
    setIsProviderListExpanded(false);
  }, []);

  const geoUsesBbox = !!mapBbox;
  const geoUsesRadius = !mapBbox;

  // Funkcja do pobierania geolokalizacji użytkownika
  const getUserLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolokalizacja nie jest obsługiwana przez przeglądarkę');
      return;
    }

    const attempt = ++locationAttempt.current;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (attempt !== locationAttempt.current) return;
        const location = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          source: 'gps',
        };
        if (!isPolishPoint(location)) { setLocationError('Wybierz miejscowość w Polsce w filtrach.'); return; }
        dispatchArea({ type: 'resolved', center: location }); setTownQuery('');
        setLocationError(null);
      },
      (error) => {
        if (attempt !== locationAttempt.current) return;
        setLocationError('Nie udało się pobrać lokalizacji');
        // Never replace a denied location with a made-up Warsaw position.
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000 // 5 minut
      }
    );
  }, []);

  // Pobierz geolokalizację przy załadowaniu komponentu
  useEffect(() => {
    if (!initialIntent.center && !initialIntent.location?.center && !initialIntent.city && !initialIntent.bbox) getUserLocation();
  }, [getUserLocation]);

  // Funkcja do kalkulacji odległości między dwoma punktami (Haversine formula)
  const calculateDistance = useCallback((lat1, lng1, lat2, lng2) => {
    const R = 6371; // Promień Ziemi w km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLng/2) * Math.sin(dLng/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }, []);

  useEffect(() => {
    if (route.state?.openAI) setAiConciergeOpen(true);
  }, [route.key]);

  useEffect(() => {
    if (!incomingIntent || handledIntent.current === incomingIntent) return;
    handledIntent.current = incomingIntent;
    const service = incomingIntent.service || incomingIntent.category;
    if (service) { setSelectedServiceSlugs([String(service)]); setSelectedServices([String(service)]); setFilters(previous => ({ ...previous, search: '' })); }
    const point = incomingIntent.location?.center || incomingIntent.center;
    if (isPolishPoint(point)) { locationAttempt.current++; dispatchArea({ type: 'resolved', center: point, location: incomingIntent.location }); }
    if (incomingIntent.city) setTownQuery(incomingIntent.city);
  }, [incomingIntent]);

  useEffect(() => {
    if (!incomingIntent?.city || incomingIntent.location?.token || incomingIntent.center) return;
    const controller = new AbortController();
    postDiscovery('locations', { query: incomingIntent.city }, controller.signal).then(result => {
      const exact = result.items?.filter(x => x.label.localeCompare(incomingIntent.city, 'pl', { sensitivity: 'base' }) === 0) || [];
      if (exact.length === 1) { locationAttempt.current++; dispatchArea({ type: 'resolved', location: exact[0], center: { ...exact[0].center, label: exact[0].label } }); }
      else setLocationError('Wybierz konkretną miejscowość w filtrach — nie zakładamy automatycznie lokalizacji.');
    }).catch(() => { if (!controller.signal.aborted) setLocationError('Wybierz miejscowość w filtrach lub użyj lokalizacji.'); });
    return () => controller.abort();
  }, [incomingIntent?.city]);

  // Funkcja do aktualizacji filtrów i URL
  const updateFilters = useCallback((newFilters) => {
    setFilters(newFilters);
    
    const chosenService = newFilters.subcategorySlug || newFilters.categorySlug;
    if (chosenService) {
      setSelectedServiceSlugs([String(chosenService)]);
      setSelectedServices([newFilters.subcategory || newFilters.category || String(chosenService)]);
    }
  }, []);

  // Funkcja do czyszczenia filtra wyszukiwania
  const clearSearchFilter = () => {
    const newFilters = { ...filters };
    delete newFilters.search;
    updateFilters(newFilters);
  };

  // Przekierowanie usługodawcy na jego Home
  useEffect(() => {
    if (!user) return;
    
    // Sprawdź czy użytkownik jest company i przekieruj do panelu firmy
    const isCompanyUser = user.role === "company_owner" || 
                         user.role === "company_manager" ||
                         (user.company && (user.roleInCompany === "owner" || user.roleInCompany === "manager"));
    
    if (isCompanyUser) {
        navigate("/account/company", { replace: true });
      return;
    }
    
    // Sprawdź czy użytkownik jest provider i przekieruj do panelu providera
    if (user.role === "provider") {
      navigate("/provider-home", { replace: true });
    }
  }, [user, navigate]);

  const [isProviderListExpanded, setIsProviderListExpanded] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [isMobileLandscape, setIsMobileLandscape] = useState(false);
  /** Mobile /map: pełny ekran mapy (ukrywa nav, okruszki, filtry, tab bar) */
  const [mapMobileImmersive, setMapMobileImmersive] = useState(false);

  useEffect(() => {
    const updateViewport = () => {
      const isLandscape = window.innerWidth > window.innerHeight;
      const isPhoneLandscape = isLandscape && window.innerHeight <= 500 && window.innerWidth < 1024;
      setIsMobileLandscape(isPhoneLandscape);
      // W poziomie na telefonie traktuj widok jak mobile (mimo szerokości > 640).
      setIsMobileViewport(window.innerWidth < 640 || isPhoneLandscape);
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  useEffect(() => {
    if (!isMobileViewport) return;
    // Jawny link (np. CTA z landing page) ma pierwszeństwo przed zapamiętanym widokiem.
    if (normalizeMobileViewMode(searchParams.get("view"))) return;
    try {
      const savedView = normalizeMobileViewMode(localStorage.getItem(MOBILE_VIEW_STORAGE_KEY));
      if (savedView) setViewMode((current) => (current === savedView ? current : savedView));
    } catch (_) {}
  }, [isMobileViewport, searchParams]);

  useEffect(() => {
    if (isMobileViewport && viewMode === "split") {
      setViewMode("list");
    }
  }, [isMobileViewport, viewMode]);

  useEffect(() => {
    if (!isMobileViewport) return;
    const current = normalizeMobileViewMode(viewMode);
    if (!current) return;

    try {
      localStorage.setItem(MOBILE_VIEW_STORAGE_KEY, current);
    } catch (_) {}
  }, [isMobileViewport, viewMode]);

  // Przy zmianie widoku resetujemy tylko rozwinięcie listy, nie zapytanie ani mapę.
  useEffect(() => {
    if (viewMode === 'map') {
      setIsProviderListExpanded(false); // Zwiń listę przy zmianie na mapę
    }
    // Resetuj stan "pokaż więcej" przy zmianie trybu
    setShowAllProviders(false);
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== "map" || showAdvancedFilters) {
      setIsProviderListExpanded(false);
      setMapMobileImmersive(false);
    }
  }, [viewMode, showAdvancedFilters]);

  useEffect(() => {
    if (!isMobileViewport) setMapMobileImmersive(false);
  }, [isMobileViewport]);

  useEffect(() => {
    const active =
      isMobileViewport &&
      viewMode === "map" &&
      !showAdvancedFilters &&
      mapMobileImmersive;
    if (active) {
      document.body.classList.add("qs-map-immersive");
    } else {
      document.body.classList.remove("qs-map-immersive");
    }
    return () => {
      document.body.classList.remove("qs-map-immersive");
    };
  }, [isMobileViewport, viewMode, showAdvancedFilters, mapMobileImmersive]);

  /** Bez min-h-screen w trybie mapy — inaczej dokument > viewport i sticky nav „pływa” przy overscroll. */
  useEffect(() => {
    if (viewMode !== "map" || !isMobileViewport) return undefined;
    document.documentElement.classList.add("qs-map-route-scroll-lock");
    return () => {
      document.documentElement.classList.remove("qs-map-route-scroll-lock");
    };
  }, [viewMode, isMobileViewport]);

  useEffect(() => {
    if (compare.items.length > 0) {
      document.body.classList.add("qs-compare-bar-visible");
    } else {
      document.body.classList.remove("qs-compare-bar-visible");
    }
    return () => document.body.classList.remove("qs-compare-bar-visible");
  }, [compare.items.length]);

  useEffect(() => {
    if (!mapMobileImmersive) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setMapMobileImmersive(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mapMobileImmersive]);

  // Filtry prezentacji i sortowanie uzupełniają odpowiedź /api/search.
  const list = useMemo(() => {
    const filtered = providers.map(p => ({ ...p })).filter((p) => {
      // Filtrowanie po wyszukiwanym tekście
      if (filters.search) {
        const searchLower = filters.search.toLowerCase();
        const matchesName = p.name?.toLowerCase().includes(searchLower);
        const matchesService = p.service?.toLowerCase().includes(searchLower);
        const matchesBio = p.bio?.toLowerCase().includes(searchLower);
        if (!matchesName && !matchesService && !matchesBio) return false;
      }
      
      if (filters.level && filters.level !== "any" && p.level !== filters.level) return false;
      if (filters.minRating && (p.rating ?? 0) < filters.minRating) return false;
      if (filters.budgetMin || filters.budgetMax) {
        const min = Number(p.priceFrom ?? p.price ?? 0);
        const max = Number(p.priceTo ?? p.priceFrom ?? p.price ?? 99999);
        const lo = Number(filters.budgetMin || 0);
        const hi = Number(filters.budgetMax || 99999);
        if (max < lo || min > hi) return false;
      }
      
      // Po przesunięciu mapy obowiązuje bbox także w widoku listy.
      if (geoUsesRadius && searchLocation && p.lat && p.lng) {
        const distance = calculateDistance(
          searchLocation.lat,
          searchLocation.lng,
          p.lat, 
          p.lng
        );
        p.distanceKm = Math.round(distance * 10) / 10;
        const radiusKm = Number(appliedDistance) || 50;
        if (radiusKm > 0 && distance > radiusKm) return false;
      } else if (searchLocation && p.lat && p.lng) {
        const distance = calculateDistance(
          searchLocation.lat,
          searchLocation.lng,
          p.lat,
          p.lng
        );
        p.distanceKm = Math.round(distance * 10) / 10;
      }
      
      // Filtry z ResultsToolbar
      if (verifiedOnly && !isVerifiedProvider(p)) return false;
      // PRO: sprawdź providerTier (nowy system) lub level (stary system) dla kompatybilności
      if (proOnly && !(p.providerTier === 'pro' || p.level === 'pro')) return false;
      
      // quick filter – tu możesz mapować quick->service id i zapytać backend
      return true;
    });

    // Sortowanie
    if (sortBy && sortBy !== 'default') {
      const getPrice = (p) => {
        const from = p.priceFrom ?? p.price?.from ?? p.price ?? 0;
        const to = p.priceTo ?? p.price?.to ?? p.price ?? 0;
        return typeof from === 'number' && typeof to === 'number' ? (from + to) / 2 : (Number(from) || Number(to) || 0);
      };
      const sorted = [...filtered].sort((a, b) => {
        switch (sortBy) {
          case 'rating_desc':
            return (b.rating ?? b.averageRating ?? 0) - (a.rating ?? a.averageRating ?? 0);
          case 'rating_asc':
            return (a.rating ?? a.averageRating ?? 0) - (b.rating ?? b.averageRating ?? 0);
          case 'distance_far':
            return (b.distanceKm ?? 0) - (a.distanceKm ?? 0);
          case 'distance_near':
            return (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
          case 'price_desc':
            return getPrice(b) - getPrice(a);
          case 'price_asc':
            return getPrice(a) - getPrice(b);
          default:
            return 0;
        }
      });
      return sorted;
    }
    return [...filtered].sort((a, b) => Number(isPromotedProvider(b)) - Number(isPromotedProvider(a)));
  }, [providers, filters, quick, searchLocation, appliedDistance, geoUsesRadius, calculateDistance, verifiedOnly, proOnly, selectedServices, selectedServiceSlugs, sortBy]);

  // Podłączone do /api/search z filtrami
  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams();
    // Usunięto hardkodowaną lokalizację - pozwalamy na wyszukiwanie we wszystkich miastach
    if (filters.search) qs.set("q", String(filters.search));
    if (filters.level && filters.level !== "any") qs.set("level", String(filters.level));
    if (filters.minRating) qs.set("minRating", String(filters.minRating));
    if (filters.budgetMin) qs.set("budgetMin", String(filters.budgetMin));
    if (filters.budgetMax) qs.set("budgetMax", String(filters.budgetMax));
    if (filters.paymentType && filters.paymentType !== 'any') qs.set("paymentType", String(filters.paymentType));
    if (filters.instantChat) qs.set('instantChat', 'true');
    if (quick) qs.set("quick", String(quick));
    if (verifiedOnly) qs.set("verifiedOnly", String(verifiedOnly));
    if (selectedServiceSlugs.length > 0) qs.set("service", selectedServiceSlugs.join(","));
    if (geoUsesBbox && mapBbox) {
      qs.set("bbox", String(mapBbox));
    } else if (geoUsesRadius && searchLocation?.lat != null && searchLocation?.lng != null) {
      qs.set("lat", String(searchLocation.lat));
      qs.set("lng", String(searchLocation.lng));
      qs.set("radius", String(appliedDistance || 50));
    }

    (async () => {
      let res;
      try {
        res = await fetch(apiUrl(`/api/search?${qs.toString()}`), {
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
          },
        });
        const data = await res.json();
        if (!res.ok) {
          trackClientApiError("/api/search", res.status, data?.message);
          throw new Error(data?.message || "Błąd pobierania wykonawców");
        }
        // Backend zwraca dane bezpośrednio w tablicy, nie w data.providers
        const items = Array.isArray(data) ? data : (data?.providers || data?.results || []);
        
        // Track search event
        trackSearch(filters.search || '', {
          level: filters.level,
          minRating: filters.minRating,
          budgetMin: filters.budgetMin,
          budgetMax: filters.budgetMax,
          quick,
          verifiedOnly,
          proOnly
        }, items.length);
        
        const mapped = items.map((p) => ({
          id: p._id || p.id,
          _id: p._id || p.id, // Dodaj _id dla kompatybilności z chatFlow
          name: p.name || p.displayName || "Wykonawca",
          rating: p.rating ?? p.averageRating ?? 0,
          distanceKm: p.distanceKm ?? p.distance ?? null,
          priceFrom: p.priceFrom ?? p.price?.from ?? p.price ?? null,
          priceTo: p.priceTo ?? p.price?.to ?? null,
          level: p.level || p.tier || null,
          providerTier: p.providerTier || null,
          verified: !!p.verified || !!p.verification?.verified,
          verification: p.verification || null, // Dodaj pełny obiekt verification
          badges: p.badges || [], // Dodaj badges
          lat: p.location?.lat ?? p.lat,
          lng: p.location?.lng ?? p.lng,
          avatarUrl: p.avatarUrl || p.avatar || null,
          service: p.matchedServiceName || p.serviceName || p.service || null,
          services: p.services || [], // Tablica ID usług (ObjectId) - potrzebne dla chatFlow
          allServices: p.allServices || [], // wszystkie usługi providera (nazwy)
          serviceIds: p.serviceIds || p.services || [],
          provider_status: p.provider_status || null,
          promo: p.promo || {},
          isSponsored: p._sponsored === true,
          _sponsored: p._sponsored === true,
          _campaignId: p._campaignId || null,
          headline: p.headline || "",
          bio: p.bio || p.description || "",
          online: p.online ?? false,
          b2b: p.b2b ?? false,
        }));
        const strictFiltersActive =
          selectedServiceSlugs.length > 0 ||
          !!(filters?.search && String(filters.search).trim()) ||
          verifiedOnly ||
          proOnly;
        const allowDemoFallback =
          import.meta.env.DEV && !strictFiltersActive;
        if (!mapped.length) {
          setProviders(allowDemoFallback ? DEMO_PROVIDERS : []);
        } else {
          setProviders(mapped);
        }
      } catch (e) {
        if (e.name !== "AbortError") {
          if (!res) {
            trackClientApiError("/api/search", 0, e.message);
          } else if (res.ok) {
            trackClientApiError("/api/search", res.status, e.message);
          }
          const strict =
            selectedServiceSlugs.length > 0 ||
            !!(filters?.search && String(filters.search).trim()) ||
            verifiedOnly ||
            proOnly;
          setProviders(import.meta.env.DEV && !strict ? DEMO_PROVIDERS : []);
        }
      } finally {
        // Wyłącz spinner na przycisku „Przeszukaj ten obszar" niezależnie od wyniku.
        setMapLoading(false);
      }
    })();

    return () => controller.abort();
  }, [filters, quick, verifiedOnly, proOnly, selectedServiceSlugs, mapBbox, geoUsesBbox, geoUsesRadius, appliedDistance, searchLocation, trackClientApiError, trackSearch]);

  // Gdy zmieniają się filtry / wyszukiwanie tekstowe / kategorie – reset bbox,
  // żeby nie zostać uwięzionym w starym obszarze mapy.
  // Filters and view switches keep the same selected area. Only an explicit
  // radius/location change resets it above; panning never starts a second chat.

  const handleSelect = (provider) => {
    navigate(`/provider/${provider.id || provider._id}`);
  };

  const handleQuote = async (provider) => {
    // Przejście do profilu providera z otwartym modalem "Zapytaj o wycenę"
    navigate(`/provider/${provider.id || provider._id}`, {
      state: {
        provider,
        openQuote: true,
      },
    });
  };

  const handleQuickView = (provider) => {
    setProviderPreview({ 
      open: true, 
      providerId: provider.id || provider._id 
    });
  };


  const center = userLocation ? [userLocation.lat, userLocation.lng] : [52, 19];
  const externalSearch = useMarketplaceExternalSearch({ services: selectedServiceSlugs, query: filters.search,
    ...area.applied, city: searchLocation?.label || '',
    verifiedOnly, proOnly, filters, areaRevision: area.revision, areaPending });
  const onExternalStatus = useCallback(status => setExternalUi(previous => mergePlacesUi(previous, status)), []);
  const onExternalSelect = useCallback(id => { setSelectedExternalId(id); setIsProviderListExpanded(true); }, []);
  const onExternalClose = useCallback(() => setSelectedExternalId(null), []);
  useEffect(() => { if (externalSearch.status === 'loading') setSelectedExternalId(null); }, [externalSearch.status]);
  const externalRequestKey = placesRequestKey(externalSearch.data?.sources?.external?.request);
  const currentExternalUi = useMemo(() => externalUi?.requestKey === externalRequestKey ? externalUi
    : externalRequestKey ? mergePlacesUi(externalUi, { requestKey: externalRequestKey, status: 'loading', count: 0, points: [] }) : null,
    [externalUi, externalRequestKey]);
  const googleLoading = Boolean(externalSearch.showResults && externalRequestKey && currentExternalUi?.status === 'loading');
  useEffect(() => {
    // UI Kit does not fetch/render results inside a display:none result panel.
    if (viewMode === 'map' && googleLoading) setIsProviderListExpanded(true);
  }, [viewMode, googleLoading]);
  const externalPoints = useMemo(() => externalSearch.showResults ? [
    ...(currentExternalUi?.points || []),
    ...(externalSearch.data?.businesses || []).filter(b => b.position).map(b => ({ id: `web:${b.sourceId}`, ...b.position })),
  ].filter(point => pointInSearchArea(point, area.applied)) : [],
    [currentExternalUi, externalSearch.showResults, externalSearch.data, area.applied]);
  const externalNotice = externalMapNotice(externalSearch, currentExternalUi, externalPoints.length);
  const mapProviders = useMemo(() => list.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng)), [list]);
  useEffect(() => { setSelectedExternalId(null); }, [externalSearch.data?.searchId]);

  // map layout helpers
  const mapTopOffsetPx = isMobileLandscape
    ? (activeFilters.length > 0 ? 96 : 84)
    : (activeFilters.length > 0 ? 128 : 112);
  /** Pasek „Dostępni wykonawcy” — tuż pod górną krawędzią mapy (wcześniej ~300px wyglądał jak „na środku”). */
  const mapProviderDockTopPx = mapTopOffsetPx + 118;
  const isCompactMobileSplit = isMobileViewport && viewMode === "split";
  const providersInList =
    viewMode === "list"
      ? (showAllProviders ? list : list.slice(0, 20))
      : isCompactMobileSplit
      ? list.slice(0, 3)
      : list;

  // Handler dla Asystenta AI - przejście do tworzenia zlecenia
  const handleAIConciergeOrder = useCallback((orderData) => {
    if (!orderData) {
      console.error('handleAIConciergeOrder: brak danych zlecenia');
      return;
    }

    // Przekieruj do tworzenia zlecenia z danymi z AI Concierge
    navigate('/create-order', { 
      state: { 
        fromAI: true,
        prefill: {
        description: orderData.description,
        service: orderData.service,
          urgency: orderData.urgency || 'flexible',
          diySteps: orderData.diySteps,
          parts: orderData.parts,
        }
      } 
    });
    setAiConciergeOpen(false);
  }, [navigate]);

  const clearHomeFilters = useCallback(() => {
    setVerifiedOnly(false);
    setProOnly(false);
    dispatchArea({ type: 'clear' });
    setTownQuery(searchLocation?.label || '');
    setSelectedServices([]);
    setSelectedServiceSlugs([]);
    updateFilters({});
    setActiveFilters([]);
    setClearCategoryTrigger((prev) => prev + 1);
  }, [updateFilters, searchParams, setSearchParams, searchLocation?.label]);

  const handleMobileCategorySelect = useCallback((sel) => {
    handleCategorySelect(sel);
  }, [handleCategorySelect]);

  const mobileQuickFiltersActive =
    verifiedOnly || proOnly || activeFilters.length > 0 || (selectedServices?.length ?? 0) > 0;

  const locationControl = <div className="mx-auto w-full max-w-6xl px-3 py-2">
    <button type="button" onClick={() => setShowAdvancedFilters(true)} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border bg-white px-3 py-2 text-left text-sm" aria-label="Ustaw miejscowość wyszukiwania">
      <MapPin className="h-4 w-4 shrink-0" aria-hidden />{searchLocation?.label || (searchLocation ? 'Twoja lokalizacja (GPS)' : townQuery || 'Gdzie szukasz? Wybierz miejscowość')}{searchLocation && <span className="ml-auto text-xs text-slate-500">{mapBbox ? 'Obszar mapy' : `${appliedDistance} km`}</span>}
    </button>
    {!selectedServiceSlugs.length && !filters.search && <p className="mt-1 text-xs text-slate-700">Wybierz usługę w przycisku „Kategoria”, aby znaleźć odpowiednich wykonawców.</p>}
  </div>;
  const mobileSearchToolbar = (
    <div
      data-qs-home-mobile-toolbar
      className="qs-home-map-shell-interactive relative z-30 shrink-0 overflow-visible border-b border-slate-200/40 bg-white/90 shadow-sm backdrop-blur-md"
    >
      {locationControl}
      <div className="flex items-center gap-2 px-2 py-2">
        <MobileViewModeToggle
          viewMode={viewMode}
          ariaLabel="Widok wyszukiwania"
          onChange={setViewMode}
        />
        <p className="min-w-0 flex-1 truncate text-xs text-slate-600" aria-live="polite">
          <span className="block">Helpfli: <span className="font-semibold tabular-nums text-slate-800">{list.length}</span></span>
          <span className="block">Zewn.: {externalSearch.showResults ? (currentExternalUi?.count || 0) + (externalSearch.data?.businesses || []).filter(b => !['directory','article','job_listing'].includes(b.listingType)).length : '…'}</span>
        </p>
        <ServiceCategoryDropdown
          compact
          menuPortal
          showIcon={false}
          className="shrink-0"
          placeholder="Kategoria"
          clearTrigger={clearCategoryTrigger}
          onCategorySelect={handleMobileCategorySelect}
        />
        <button
          type="button"
          onClick={() => setShowAdvancedFilters(true)}
          className="qs-tap-target relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50"
          aria-label="Wszystkie filtry"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          {mobileQuickFiltersActive && (
            <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-indigo-600 ring-2 ring-white" aria-hidden />
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={
        viewMode === "map"
          ? "relative min-h-0 overflow-hidden bg-slate-50"
          : "min-h-screen bg-slate-50"
      }
    >
      <SEOHead
        title="Szukaj wykonawców | Helpfli"
        description="Znajdź sprawdzonych wykonawców w swojej okolicy. Hydraulik, elektryk, sprzątanie i inne usługi — porównaj oferty i wybierz najlepszą."
        canonical="/home"
        robots="noindex, follow"
      ><meta name="referrer" content="strict-origin-when-cross-origin" /></SEOHead>
      {viewMode !== 'map' && (isMobileViewport ? mobileSearchToolbar : locationControl)}
      {user?.role === 'client' && viewMode !== 'map' && !isMobileViewport && (
        <div className="max-w-7xl mx-auto px-4 pt-3 md:px-6 md:pt-4">
          <WelcomeCreditBanner variant="compact" />
        </div>
      )}
      {/* Pasek: dropdown kategorii (dwukolumnowy) + toolbar wyników — w /map toolbar jest w skorupie mapy */}
      {viewMode !== "map" && !isMobileViewport && (
        <>
          {/* Toolbar - poza flex container, aby sticky działało poprawnie */}
          <ResultsToolbar
            searchQuery={filters.search}
            resultsCount={list.length}
            location={userLocation?.label || 'wybranym obszarze'}
            sortBy={sortBy}
            onSortChange={setSortBy}
            verifiedOnly={verifiedOnly}
            onVerifiedOnlyChange={(v) => {
              setVerifiedOnly(v);
              trackFilterApplied("verified_only", v);
            }}
            proOnly={proOnly}
            onProOnlyChange={(v) => {
              setProOnly(v);
              trackFilterApplied("pro_only", v);
            }}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            hideViewSwitcher
            categorySelector={
              <ServiceCategoryDropdown
                className="w-full sm:w-64"
                placeholder="Kategoria"
                clearTrigger={clearCategoryTrigger}
                onCategorySelect={handleCategorySelect}
              />
            }
            showLeftInfo={false}
            hasActiveFilters={activeFilters.length > 0}
            onClearFilters={clearHomeFilters}
            rightExtra={
              <button
                type="button"
                onClick={() => setShowAdvancedFilters(true)}
                className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-slate-50 sm:px-3 sm:py-2 sm:text-sm"
              >
                <span className="sm:hidden">Filtry</span>
                <span className="hidden sm:inline">Wszystkie filtry</span>
              </button>
            }
          />
          {viewMode === "list" && (
            <div className="border-b border-slate-200/80 bg-slate-50/90">
              <div className="max-w-6xl mx-auto flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-sm">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
                  <span className="shrink-0 text-slate-600">Promień wyszukiwania</span>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    step={5}
                    value={maxDistance}
                    onChange={(e) => setMaxDistance(Number(e.target.value))}
                    className="min-w-[8rem] flex-1 max-w-xs"
                    aria-label="Promień wyszukiwania w kilometrach"
                  />
                  <span className="shrink-0 font-semibold text-slate-800 tabular-nums">{maxDistance} km</span>
                </div>
                <p className="text-xs text-slate-500">
                  {mapBbox ? "Wyniki z ostatnio przeszukanego obszaru mapy."
                    : searchLocation ? `Wyświetlane wyniki: promień ${appliedDistance} km od wybranej lokalizacji.`
                    : "Ustaw miejscowość w filtrach lub użyj swojej lokalizacji, aby zawęzić wyniki."}
                </p>
                {areaPending && <MarketplaceAreaPrompt mode={area.draft.mode} radiusKm={maxDistance}
                  busy={mapLoading || externalSearch.status === 'loading'} onApply={applySearchArea} />}
              </div>
            </div>
          )}
          <div className="max-w-6xl mx-auto px-4 pt-4">
          <div className="flex flex-col gap-4 items-stretch">

          {/* Top usługi (jak na landing page) - ukryj w trybie mapy */}
          {viewMode !== "map" && (
          <div className="mt-3">
            <PopularServices
              onPick={(payload, isSelected) => {
                if (!payload?.slug) return;
                const slug = String(payload.slug).trim();
                const label = payload.label || slug;
                setSelectedServiceSlugs((prev) => {
                  const cur = prev || [];
                  if (isSelected) return Array.from(new Set([...cur, slug]));
                  return cur.filter((s) => s !== slug);
                });
                setSelectedServices((prev) => {
                  const current = prev || [];
                  if (isSelected) {
                    return Array.from(new Set([...current, label]));
                  }
                  return current.filter((n) => n !== label);
                });
              }}
            />
          </div>
          )}
          </div>
        </div>
        </>
      )}

      {/* Advanced Filters Drawer */}
      <AdvancedFilters
        isOpen={showAdvancedFilters}
        onClose={() => setShowAdvancedFilters(false)}
        filters={filters}
        onFiltersChange={(next) => updateFilters(next)}
        maxDistance={maxDistance}
        onMaxDistanceChange={setMaxDistance}
        userLocation={userLocation}
        locationError={locationError}
        onRequestLocation={getUserLocation}
        showDistanceFilter
        locationPicker={externalSearch.config?.locationsEnabled ? <LocationPicker config={externalSearch.config}
          city={townQuery} location={townRecord} onChange={(city, location) => {
            setTownQuery(city);
            if (!location) dispatchArea({ type: 'locationText' });
            if (location?.center) { locationAttempt.current++; dispatchArea({ type: 'location', location,
              center: { ...location.center, source: 'selected', label: location.label } }); setLocationError(null); }
          }} /> : null}
        verifiedOnly={verifiedOnly}
        proOnly={proOnly}
        onVerifiedOnlyChange={setVerifiedOnly}
        onProOnlyChange={setProOnly}
        onApply={() => {
          if (area.draft.mode === 'radius') applySearchArea();
          setShowAdvancedFilters(false);
        }}
        onClear={clearHomeFilters}
      />

      {/* Usunięto sekcję rekomendacji pod aktywnymi filtrami */}

      <MarketplaceResultsLayout
        viewMode={viewMode} onViewChange={setViewMode} mobile={isMobileViewport}
        expanded={isProviderListExpanded} onExpandedChange={setIsProviderListExpanded}
        hidePanel={showAdvancedFilters} dockTop={mapProviderDockTopPx}
        providers={list} visibleProviders={providersInList} externalSearch={externalSearch} externalCount={currentExternalUi?.count || 0} externalNotice={externalNotice} googleLoading={googleLoading}
        areaPrompt={areaPending ? <MarketplaceAreaPrompt floating mode={area.draft.mode} radiusKm={maxDistance}
          busy={mapLoading || externalSearch.status === 'loading'} onApply={applySearchArea} /> : null}
        selectedExternalId={selectedExternalId} onExternalSelect={onExternalSelect} onExternalClose={onExternalClose} onExternalStatus={onExternalStatus}
        onSelect={p => { trackProviderView(p.id); handleSelect(p); }} onQuote={handleQuote}
        onCompare={toggleCompare} comparedIds={compare.items.map(p => p.id)}
        service={filters.search || serviceDisplayName(selectedServiceSlugs[0]) || ''} searchLocation={searchLocation} onClear={clearHomeFilters}
        showAll={showAllProviders} onShowAll={() => setShowAllProviders(true)}
        toolbar={isMobileViewport ? mobileSearchToolbar : <div className="mx-auto max-w-6xl px-3 py-2">
          {locationControl}
          <ResultsToolbar
            searchQuery={filters.search} resultsCount={list.length} location={townQuery || 'wybranym obszarze'}
            sortBy={sortBy} onSortChange={setSortBy} verifiedOnly={verifiedOnly} onVerifiedOnlyChange={setVerifiedOnly}
            proOnly={proOnly} onProOnlyChange={setProOnly} viewMode={viewMode} onViewModeChange={setViewMode}
            showLeftInfo={false} hideViewSwitcher hasActiveFilters={activeFilters.length > 0} onClearFilters={clearHomeFilters}
            categorySelector={<ServiceCategoryDropdown className="w-full sm:w-64" placeholder="Kategoria" clearTrigger={clearCategoryTrigger} onCategorySelect={handleCategorySelect} />}
            rightExtra={<button type="button" className="min-h-[44px] rounded-lg border px-3 text-sm" onClick={() => setShowAdvancedFilters(true)}>Wszystkie filtry</button>}
          />
        </div>}
        map={<MapViewEnhanced providers={mapProviders} center={center} zoom={userLocation ? 11 : 6}
          height="h-full" searchCenter={userLocation} autoLocate={false} onRequestLocation={getUserLocation}
          onSelect={p => { trackProviderView(p.id); handleSelect(p); }} onQuickView={handleQuickView}
          onCompare={toggleCompare} profileCoords={profileCoords}
          onViewportChange={handleMapAreaSearch} mapLoading={mapLoading}
          externalPoints={externalPoints} selectedExternalId={selectedExternalId} onExternalSelect={onExternalSelect}
          showImmersiveControl={isMobileViewport && !showAdvancedFilters} mapImmersive={mapMobileImmersive}
          onToggleMapImmersive={() => setMapMobileImmersive(v => !v)} />}
      />


      {/* Sekcje poniżej wyników: Top usługodawcy + MiniFAQ - ukryj w trybie mapy */}
      {viewMode !== "map" && (
        <>
          <div className="max-w-6xl mx-auto px-4 mt-12 space-y-12">
            <TopProviders
              service={filters.search}
              city={userLocation?.label || ''}
            />
            <MiniFAQ />
          </div>
          <Footer />
        </>
      )}

      {/* Sticky porównywarka */}
      <CompareBar 
        items={compare.items} 
        onClear={compare.clear}
        onCompare={() => setCompareModalOpen(true)}
        onRemove={(i) => toggleCompare(i)}
      />

      {/* Compare Modal */}
      <CompareModal
        open={compareModalOpen}
        onClose={() => setCompareModalOpen(false)}
        items={compare.items}
      />

      {/* AI Concierge Modal - ujednolicony chat z AI */}
      <UnifiedAIConcierge
        mode="modal"
        open={aiConciergeOpen}
        onClose={() => setAiConciergeOpen(false)}
        seedQuery=""
        onCreateOrder={handleAIConciergeOrder}
      />


      {/* Provider Preview Modal */}
      <ProviderPreview
        providerId={providerPreview.providerId}
        open={providerPreview.open}
        onClose={() => setProviderPreview({ open: false, providerId: null })}
      />

      {/* Pop-up "Pierwszy Wykonawca" – po ~25 s, niezarejestrowanym / klientom */}
      <FoundingProviderPopup />
    </div>
  );
}
