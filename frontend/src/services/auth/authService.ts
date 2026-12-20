import { AdminInviteCodeRecord, UserProfile } from '../../types/backend';
import { RegistrationPayload } from '../../types/heatwave';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

export interface AuthSession {
  profile: UserProfile;
  /** Held strictly in JS memory (never persisted to localStorage). */
  accessToken: string | null;
}

export interface SignInCredentials {
  email: string;
  password: string;
}

/**
 * Authentication & UserProfile contract.
 * Map directly to AWS Amplify Auth (Cognito) + UserProfile GraphQL/HTTP API
 * once the Amplify backend outputs (amplify_outputs.json) are provided.
 */
export interface AuthService {
  signIn(credentials: SignInCredentials): Promise<AuthSession>;
  register(payload: RegistrationPayload): Promise<{ profile: UserProfile | null; requiresVerification: boolean }>;
  signOut(): Promise<void>;
  getCurrentSession(): Promise<AuthSession | null>;
  fetchUserProfile(userId: string): Promise<UserProfile>;
  listAdminInviteCodes(): Promise<AdminInviteCodeRecord[]>;
  issueAdminInviteCode(): Promise<AdminInviteCodeRecord>;
}

export function createAuthService(client: ApiClient = heatWaveApiClient): AuthService {
  return {
    async signIn() {
      // Do not invent Cognito / Auth REST endpoint paths.
      if (!client.isConfigured()) {
        throw new BackendNotConfiguredError('auth.signIn');
      }
      throw new BackendNotConfiguredError(
        'auth.signIn',
        undefined,
        'Authentication route is awaiting Amplify Gen 2 backend configuration.'
      );
    },

    async register() {
      if (!client.isConfigured()) {
        throw new BackendNotConfiguredError('auth.register');
      }
      throw new BackendNotConfiguredError(
        'auth.register',
        undefined,
        'Registration and UserProfile creation route is awaiting Amplify Gen 2 backend configuration.'
      );
    },

    async signOut() {
      // Signing out clears in-memory session state; backend revocation hooks in once configured.
      if (!client.isConfigured()) {
        return;
      }
    },

    async getCurrentSession() {
      return null;
    },

    async fetchUserProfile() {
      throw new BackendNotConfiguredError('auth.fetchUserProfile');
    },

    async listAdminInviteCodes() {
      throw new BackendNotConfiguredError('admin.listInviteCodes');
    },

    async issueAdminInviteCode() {
      throw new BackendNotConfiguredError('admin.issueInviteCode');
    },
  };
}

export const authService: AuthService = createAuthService();
