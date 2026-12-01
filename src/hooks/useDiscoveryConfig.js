import { useEffect, useState } from 'react';
import { apiUrl } from '../lib/apiUrl';

export function useDiscoveryConfig() {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    fetch(apiUrl('/api/discovery/config'), { signal: controller.signal, credentials: 'omit' })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (!controller.signal.aborted) setConfig(data); })
      .catch(() => {})
      .finally(() => { clearTimeout(timeout); setLoading(false); });
    return () => { controller.abort(); clearTimeout(timeout); };
  }, []);
  return { config, loading };
}
