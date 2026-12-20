import { BackendFunctionGroup } from '../../types/backend';

export class BackendNotConfiguredError extends Error {
  readonly code = 'BACKEND_NOT_CONFIGURED';
  readonly operation: string;
  readonly functionGroup?: BackendFunctionGroup;

  constructor(operation: string, functionGroup?: BackendFunctionGroup, detail?: string) {
    const scope = functionGroup ? `${functionGroup} / ${operation}` : operation;
    super(
      detail ||
        `Backend endpoint is not configured for "${scope}". Connect the HeatWave API base URL and operation routes before performing this action.`
    );
    this.name = 'BackendNotConfiguredError';
    this.operation = operation;
    this.functionGroup = functionGroup;
  }
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly operation: string;
  readonly body?: unknown;

  constructor(status: number, operation: string, message: string, body?: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.operation = operation;
    this.body = body;
  }
}

export function isBackendNotConfiguredError(error: unknown): error is BackendNotConfiguredError {
  return error instanceof BackendNotConfiguredError;
}

export function getUserFacingErrorMessage(error: unknown): string {
  if (error instanceof BackendNotConfiguredError) {
    return error.message;
  }
  if (error instanceof ApiRequestError) {
    return error.message || `Request failed (${error.status}).`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred. Please try again.';
}
