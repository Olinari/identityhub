export interface SessionRecord {
  idHash: string;
  userId: string;
  userEmail: string;
  tenantId: string;
  tenantName: string;
  expiresAt: string;
  lastSeenAt: string;
}
