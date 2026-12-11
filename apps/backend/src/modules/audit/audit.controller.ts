import {
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuditService } from './audit.service';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('audit')
@UseGuards(TenantAuthGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  /**
   * DEV: Consulta o histórico de ações administrativas do sistema
   */
  @Get()
  @Roles('DEV')
  findAll(
    @Query('targetId') targetId?: string,
    @Query('actorId') actorId?: string,
    @Query('action') action?: string,
    @Query('limit') limit?: string,
  ) {
    return this.auditService.findAll({
      targetId,
      actorId,
      action,
      limit: limit ? Number(limit) : 100,
    });
  }
}
