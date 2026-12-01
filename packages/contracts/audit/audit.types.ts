export interface AuditRow {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  accountId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  requestId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface AuditDetail extends AuditRow {
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
}

export interface AuditSummary {
  total: number;
  actors: number;
  entityTypes: number;
}
