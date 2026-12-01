export interface HealthCheck {
  status: 'healthy' | 'unhealthy';
  latencyMs: number | null;
  error?: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded' | 'unhealthy';
  service: string;
  mode: string;
  timestamp: string;
  checks: { database: HealthCheck; redis: HealthCheck };
}

export interface SystemStatus {
  mode: string;
  counts: Record<string, number | string | null>;
  latestHealth: {
    component: string;
    status: string;
    latencyMs: number | null;
    capturedAt: string;
  }[];
  queues: {
    historicalData: Record<string, number> | null;
    maintenance: Record<string, number> | null;
    error?: string;
  };
}
