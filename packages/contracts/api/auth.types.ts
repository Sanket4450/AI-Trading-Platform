/** Express request fields touched by the session guard. */
export interface RequestWithSession {
  cookies?: Record<string, string | undefined>;
  headers: Record<string, string | string[] | undefined>;
  user?: unknown;
  session?: unknown;
}
