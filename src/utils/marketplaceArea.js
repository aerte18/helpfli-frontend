import { isPolishPoint, parseViewport } from './marketplaceSearch.js';

export function createMarketplaceArea(intent = {}) {
  const point = intent.location?.center || intent.center;
  const center = isPolishPoint(point) ? { ...point, ...(intent.location?.label ? { label: intent.location.label } : {}) } : null;
  const radiusKm = Number.isInteger(intent.radiusKm) && intent.radiusKm >= 5 && intent.radiusKm <= 100 && intent.radiusKm % 5 === 0 ? intent.radiusKm : 20;
  const applied = { center, radiusKm, location: intent.location?.token ? intent.location : null, bbox: parseViewport(intent.bbox) ? intent.bbox : null };
  return { applied, draft: { ...applied, mode: applied.bbox ? 'map' : 'radius' }, revision: 0 };
}
const samePoint = (a, b) => a?.lat === b?.lat && a?.lng === b?.lng;
export function hasPendingMarketplaceArea(area) {
  const { applied, draft } = area;
  return draft.mode === 'map' ? draft.bbox !== applied.bbox
    : !!applied.bbox || draft.radiusKm !== applied.radiusKm || !samePoint(draft.center, applied.center)
      || Boolean(draft.location?.token && draft.location.token !== applied.location?.token);
}
export function marketplaceAreaReducer(state, action) {
  switch (action.type) {
    case 'restore': return createMarketplaceArea(action.intent);
    case 'radius':
      if (!Number.isInteger(action.radiusKm) || action.radiusKm < 5 || action.radiusKm > 100 || action.radiusKm % 5) return state;
      return { ...state, draft: { ...state.draft, radiusKm: action.radiusKm, mode: 'radius', bbox: null } };
    case 'viewport':
      if (!action.viewport?.isUserInteraction || !action.viewport.bbox) return state;
      return { ...state, draft: { ...state.draft, mode: 'map', bbox: action.viewport.bbox } };
    case 'location':
      if (!isPolishPoint(action.center)) return state;
      return { ...state, draft: { ...state.draft, center: action.center, location: action.location || null, bbox: null, mode: 'radius' } };
    case 'locationText': return { ...state, draft: { ...state.draft, location: null } };
    case 'resolved': {
      if (!isPolishPoint(action.center)) return state;
      const location = action.location || null;
      return { applied: { ...state.applied, center: action.center, location, bbox: null },
        draft: { ...state.draft, center: action.center, location, bbox: null, mode: 'radius' }, revision: state.revision + 1 };
    }
    case 'apply': {
      if (!hasPendingMarketplaceArea(state)) return state;
      const { mode, ...draft } = state.draft;
      const applied = mode === 'map' ? { ...state.applied, bbox: draft.bbox } : { ...draft, bbox: null };
      return { applied, draft: { ...applied, mode }, revision: state.revision + 1 };
    }
    case 'clear': {
      const applied = { ...state.applied, radiusKm: 20, bbox: null };
      return { applied, draft: { ...applied, mode: 'radius' }, revision: state.revision + 1 };
    }
    default: return state;
  }
}
