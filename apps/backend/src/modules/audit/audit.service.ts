import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAuditLogDto } from './dto/create-audit-log.dto';

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Registra uma ação administrativa crítica na auditoria do sistema.
   * Ações críticas devem registrar ator, alvo, data, operação e resultado.
   */
  async log(dto: CreateAuditLogDto) {
    try {
      if (this.prisma && (this.prisma as any).auditLog) {
        return await (this.prisma as any).auditLog.create({
          data: {
            actorId: dto.actorId,
            actorName: dto.actorName,
            actorRole: dto.actorRole,
            action: dto.action,
            targetType: dto.targetType,
            targetId: dto.targetId,
            targetName: dto.targetName || null,
            details: dto.details || null,
            ipAddress: dto.ipAddress || null,
            status: dto.status || 'SUCCESS',
          },
        });
      }
    } catch (err: any) {
      this.logger.error(`Falha ao registrar log de auditoria: ${err.message}`, err.stack);
    }
    return null;
  }

  /**
   * Consulta os logs de auditoria administrativa ordenados do mais recente para o mais antigo.
   */
  async findAll(params?: {
    targetId?: string;
    actorId?: string;
    action?: string;
    limit?: number;
  }) {
    if (!this.prisma || !(this.prisma as any).auditLog) {
      return [];
    }

    const where: any = {};
    if (params?.targetId) where.targetId = params.targetId;
    if (params?.actorId) where.actorId = params.actorId;
    if (params?.action) where.action = params.action;

    const limit = Math.min(params?.limit ? Number(params.limit) : 100, 200);

    return (this.prisma as any).auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}
