import type { APIGatewayProxyEvent } from "aws-lambda";

export type UserRole = "DONOR" | "VOLUNTEER" | "SHELTER" | "ADMIN";

export interface AuthenticatedUser {
  userId: string;
  email: string;
  roles: UserRole[];
  isAdmin: boolean;
}

export interface AuthContext {
  user: AuthenticatedUser | null;
  error?: { statusCode: number; body: string };
}

/**
 * Extract and validate authenticated user from API Gateway event.
 * Expects standard Cognito User Pool authorizer context.
 *
 * @param event - APIGatewayProxyEvent from Lambda
 * @returns AuthContext with user info or error
 */
export function extractAuthContext(event: APIGatewayProxyEvent): AuthContext {
  // The event structure for API Gateway with Cognito authorizer:
  // event.requestContext.authorizer.claims contains the JWT claims
  const authorizer = event.requestContext?.authorizer;

  if (!authorizer || !("claims" in authorizer)) {
    return {
      user: null,
      error: {
        statusCode: 401,
        body: JSON.stringify({ error: "Unauthorized: No authentication context" }),
      },
    };
  }

  const claims = authorizer.claims as Record<string, string>;

  const userId = claims.sub;
  const email = claims.email;
  const groupsClaim = claims["cognito:groups"];

  if (!userId) {
    return {
      user: null,
      error: {
        statusCode: 401,
        body: JSON.stringify({ error: "Unauthorized: Missing user identifier" }),
      },
    };
  }

  // Parse groups - can be comma-separated string or array
  let roles: UserRole[] = [];
  if (groupsClaim) {
    if (typeof groupsClaim === "string") {
      roles = groupsClaim.split(",").map((g) => g.trim()) as UserRole[];
    } else if (Array.isArray(groupsClaim)) {
      roles = groupsClaim as UserRole[];
    }
  }

  const user: AuthenticatedUser = {
    userId,
    email: email || "",
    roles,
    isAdmin: roles.includes("ADMIN"),
  };

  return { user };
}

/**
 * Verify the caller has at least one of the required roles.
 */
export function requireRole(
  auth: AuthContext,
  requiredRoles: UserRole[]
): { success: true } | { success: false; error: { statusCode: number; body: string } } {
  if (!auth.user) {
    return {
      success: false,
      error: auth.error || {
        statusCode: 401,
        body: JSON.stringify({ error: "Unauthorized" }),
      },
    };
  }

  const hasRole = requiredRoles.some((role) => auth.user!.roles.includes(role));

  if (!hasRole) {
    return {
      success: false,
      error: {
        statusCode: 403,
        body: JSON.stringify({
          error: `Forbidden: Requires one of roles: ${requiredRoles.join(", ")}`
        }),
      },
    };
  }

  return { success: true };
}

/**
 * Verify the caller is the owner of a resource (by userId).
 */
export function requireOwnership(
  auth: AuthContext,
  resourceUserId: string
): { success: true } | { success: false; error: { statusCode: number; body: string } } {
  if (!auth.user) {
    return {
      success: false,
      error: auth.error || {
        statusCode: 401,
        body: JSON.stringify({ error: "Unauthorized" }),
      },
    };
  }

  if (auth.user.userId !== resourceUserId && !auth.user.isAdmin) {
    return {
      success: false,
      error: {
        statusCode: 403,
        body: JSON.stringify({ error: "Forbidden: You can only access your own resources" }),
      },
    };
  }

  return { success: true };
}

/**
 * Verify the caller can act as a specific volunteer (for pickup operations).
 * The volunteerId in the request must match the authenticated user.
 */
export function requireVolunteerIdentity(
  auth: AuthContext,
  requestVolunteerId: string
): { success: true } | { success: false; error: { statusCode: number; body: string } } {
  const roleCheck = requireRole(auth, ["VOLUNTEER", "ADMIN"]);
  if (!roleCheck.success) return roleCheck;

  if (auth.user!.userId !== requestVolunteerId && !auth.user!.isAdmin) {
    return {
      success: false,
      error: {
        statusCode: 403,
        body: JSON.stringify({
          error: "Forbidden: You can only claim pickups for yourself"
        }),
      },
    };
  }

  return { success: true };
}

/**
 * Verify the caller can act as a specific shelter (for inventory/reservation operations).
 */
export function requireShelterIdentity(
  auth: AuthContext,
  requestShelterId: string
): { success: true } | { success: false; error: { statusCode: number; body: string } } {
  const roleCheck = requireRole(auth, ["SHELTER", "ADMIN"]);
  if (!roleCheck.success) return roleCheck;

  if (auth.user!.userId !== requestShelterId && !auth.user!.isAdmin) {
    return {
      success: false,
      error: {
        statusCode: 403,
        body: JSON.stringify({
          error: "Forbidden: You can only manage reservations for your own shelter"
        }),
      },
    };
  }

  return { success: true };
}

/**
 * Verify the caller is a donor (for donation creation).
 */
export function requireDonorIdentity(
  auth: AuthContext,
  requestDonorId?: string
): { success: true } | { success: false; error: { statusCode: number; body: string } } {
  const roleCheck = requireRole(auth, ["DONOR", "ADMIN"]);
  if (!roleCheck.success) return roleCheck;

  if (requestDonorId && auth.user!.userId !== requestDonorId && !auth.user!.isAdmin) {
    return {
      success: false,
      error: {
        statusCode: 403,
        body: JSON.stringify({
          error: "Forbidden: You can only create donations for yourself"
        }),
      },
    };
  }

  return { success: true };
}