import { DataSourceAdapter } from '../core/types';
import { HttpApiDataSourceAdapter } from './httpApiAdapter';
import { MockDataSourceAdapter } from './mockAdapter';

export function createDataSourceAdapter(): DataSourceAdapter {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
  if (apiBaseUrl) {
    return new HttpApiDataSourceAdapter(apiBaseUrl);
  }
  return new MockDataSourceAdapter();
}

export { HttpApiDataSourceAdapter, MockDataSourceAdapter };
