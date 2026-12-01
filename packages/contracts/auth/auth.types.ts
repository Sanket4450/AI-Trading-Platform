export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
  sessionId?: string;
}

/** Request-scoped identity attached by the session guard. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
  sessionId: string;
}

/** Identity fields safe to expose from the authentication service. */
export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
}

export interface LoginResult {
  token: string;
  expiresAt: Date;
  user: PublicUser;
}
