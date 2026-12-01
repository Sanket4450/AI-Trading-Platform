export interface ApiRequestInit {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

/** Request provenance attached to audit and API-call records. */
export interface RequestMeta {
  requestId: string;
  ipAddress: string;
  userAgent: string;
}
