import { BackendFunctionGroup } from '../../types/backend';

/**
 * Runtime API configuration supplied via client env vars or injected at boot.
 * Never hardcode endpoint URLs or AWS credentials in frontend code.
 */
export interface HeatWaveApiConfig {
  /** Base HTTPS URL of the authenticated API Gateway / BFF proxy (empty until configured). */
  baseUrl: string | null;
  /** Optional relative paths per Lambda function group once the backend API routes are published. */
  functionGroupPaths: Partial<Record<BackendFunctionGroup, string>>;
}

function readEnvBaseUrl(): string | null {
  try {
    const raw = import.meta.env?.VITE_HEATWAVE_API_BASE_URL;
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed) return null;
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function loadDefaultApiConfig(): HeatWaveApiConfig {
  return {
    baseUrl: readEnvBaseUrl(),
    // Intentionally empty: do not invent backend route paths.
    functionGroupPaths: {},
  };
}
