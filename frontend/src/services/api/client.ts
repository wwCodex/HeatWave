import { BackendFunctionGroup } from '../../types/backend';
import { HeatWaveApiConfig, loadDefaultApiConfig } from './config';
import { ApiRequestError, BackendNotConfiguredError } from './errors';

export type AuthTokenProvider = () => string | null;

export interface HttpRequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string | null;
  operation: string;
  functionGroup?: BackendFunctionGroup;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
}

export interface ApiClient {
  isConfigured(): boolean;
  setConfig(config: Partial<HeatWaveApiConfig>): void;
  setTokenProvider(provider: AuthTokenProvider): void;
  request<TResponse>(options: HttpRequestOptions): Promise<TResponse>;
  invokeFunctionGroup<TResponse, TPayload = unknown>(params: {
    functionGroup: BackendFunctionGroup;
    operation: string;
    payload: TPayload;
    signal?: AbortSignal;
  }): Promise<TResponse>;
}

function buildSafeUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, string | number | boolean | undefined>
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${baseUrl}${normalizedPath}`);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Invalid API URL scheme.');
  }
  const baseOrigin = new URL(baseUrl).origin;
  if (url.origin !== baseOrigin) {
    throw new Error('Refusing to send authenticated request outside configured API origin.');
  }
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

export function createApiClient(initialConfig?: HeatWaveApiConfig): ApiClient {
  let config: HeatWaveApiConfig = initialConfig ?? loadDefaultApiConfig();
  let tokenProvider: AuthTokenProvider = () => null;

  const isConfigured = () => Boolean(config.baseUrl);

  const setConfig = (next: Partial<HeatWaveApiConfig>) => {
    config = {
      ...config,
      ...next,
      functionGroupPaths: {
        ...config.functionGroupPaths,
        ...(next.functionGroupPaths ?? {}),
      },
    };
  };

  const setTokenProvider = (provider: AuthTokenProvider) => {
    tokenProvider = provider;
  };

  const request = async <TResponse>(options: HttpRequestOptions): Promise<TResponse> => {
    if (!config.baseUrl || !options.path) {
      throw new BackendNotConfiguredError(options.operation, options.functionGroup);
    }

    const url = buildSafeUrl(config.baseUrl, options.path, options.query);
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    // Tokens come strictly from memory (never read from localStorage).
    const token = tokenProvider();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      method: options.method,
      headers,
      credentials: 'omit',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : await response.text().catch(() => null);

    if (!response.ok) {
      const msg =
        (payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
          ? payload.message
          : null) || `Request failed with status ${response.status}.`;
      throw new ApiRequestError(response.status, options.operation, msg, payload);
    }

    return payload as TResponse;
  };

  const invokeFunctionGroup = async <TResponse, TPayload = unknown>({
    functionGroup,
    operation,
    payload,
    signal,
  }: {
    functionGroup: BackendFunctionGroup;
    operation: string;
    payload: TPayload;
    signal?: AbortSignal;
  }): Promise<TResponse> => {
    const path = config.functionGroupPaths[functionGroup] ?? null;
    if (!config.baseUrl || !path) {
      throw new BackendNotConfiguredError(operation, functionGroup);
    }

    return request<TResponse>({
      method: 'POST',
      path,
      operation,
      functionGroup,
      // The Lambda handlers expect { operation, arguments } in the request body.
      body: { operation, arguments: payload },
      signal,
    });
  };

  return {
    isConfigured,
    setConfig,
    setTokenProvider,
    request,
    invokeFunctionGroup,
  };
}

export const heatWaveApiClient: ApiClient = createApiClient();
