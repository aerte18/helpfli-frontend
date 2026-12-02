import { Navigate, useLocation } from 'react-router-dom';
export default function LegacyDiscoveryRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const intent = location.state?.marketplaceIntent || location.state?.discovery || {
    category: params.get('category') || '', city: params.get('city') || '',
  };
  return <Navigate replace to="/home?view=map" state={{ marketplaceIntent: intent, openAI: Boolean(location.state?.discoveryAssistant) }} />;
}
