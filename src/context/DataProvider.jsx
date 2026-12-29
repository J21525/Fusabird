import { useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { buildQueryDefaults, queryClient } from '../services/queryClient.js';
import { useSettings } from '../hooks/useSettings.js';

// Ties the data cache to the settings: the "cached data" switch decides how long responses are reused.
function DataProvider({ children }) {
  const { settings } = useSettings();

  useEffect(() => {
    queryClient.setDefaultOptions(buildQueryDefaults(settings.useCache));
  }, [settings.useCache]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

export default DataProvider;
