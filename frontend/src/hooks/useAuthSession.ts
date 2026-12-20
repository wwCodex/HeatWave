import { useCallback, useEffect, useRef, useState } from 'react';
import { authService, getUserFacingErrorMessage, heatWaveApiClient } from '../services';
import { RegistrationPayload, UserProfile } from '../types/heatwave';

/**
 * Holds authenticated user session and bearer token strictly in JS memory.
 * Never persists passwords, profiles, or auth tokens to localStorage/sessionStorage.
 */
export function useAuthSession() {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const accessTokenRef = useRef<string | null>(null);

  useEffect(() => {
    heatWaveApiClient.setTokenProvider(() => accessTokenRef.current);
    return () => {
      heatWaveApiClient.setTokenProvider(() => null);
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<string | null> => {
    setIsAuthenticating(true);
    try {
      const session = await authService.signIn({ email, password });
      accessTokenRef.current = session.accessToken;
      setCurrentUser(session.profile);
      return null;
    } catch (error) {
      return getUserFacingErrorMessage(error);
    } finally {
      setIsAuthenticating(false);
    }
  }, []);

  const register = useCallback(
    async (
      payload: RegistrationPayload
    ): Promise<{ error: string | null; requiresVerification: boolean }> => {
      setIsAuthenticating(true);
      try {
        const result = await authService.register(payload);
        if (result.profile) {
          setCurrentUser(result.profile);
        }
        return { error: null, requiresVerification: result.requiresVerification };
      } catch (error) {
        return {
          error: getUserFacingErrorMessage(error),
          requiresVerification: false,
        };
      } finally {
        setIsAuthenticating(false);
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    await authService.signOut().catch(() => {});
    accessTokenRef.current = null;
    setCurrentUser(null);
  }, []);

  return {
    currentUser,
    isAuthenticated: currentUser !== null,
    isAuthenticating,
    signIn,
    register,
    signOut,
  };
}
