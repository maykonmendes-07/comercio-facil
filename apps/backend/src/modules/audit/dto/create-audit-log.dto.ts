export interface CreateAuditLogDto {
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  targetName?: string;
  details?: string;
  ipAddress?: string;
  status?: string;
}
