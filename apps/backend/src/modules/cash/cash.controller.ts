import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { CashService } from './cash.service';
import { OpenCashDto } from './dto/open-cash.dto';
import { CashMovementDto } from './dto/cash-movement.dto';
import { CloseCashDto } from './dto/close-cash.dto';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('cash')
@UseGuards(TenantAuthGuard)
export class CashController {
  constructor(private readonly cashService: CashService) {}

  @Get('status')
  async getStatus(@CurrentTenant() tenantId: string) {
    const session = await this.cashService.getActiveSession(tenantId);
    return {
      isOpen: !!session,
      session,
    };
  }

  /**
   * Consulta histórico de sessões e movimentos de caixa do estabelecimento
   */
  @Get('sessions')
  @Roles('GERENCIADOR', 'OWNER', 'DEV')
  getSessionsHistory(
    @CurrentTenant() tenantId: string,
    @Query('operatorId') operatorId?: string,
    @Query('status') status?: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.cashService.getSessionsHistory(tenantId, {
      operatorId,
      status,
      startDate,
      endDate,
    });
  }

  /**
   * Consulta os detalhes de uma sessão de caixa específica
   */
  @Get('sessions/:id')
  @Roles('GERENCIADOR', 'OWNER', 'DEV')
  getSessionById(
    @CurrentTenant() tenantId: string,
    @Param('id') sessionId: string,
  ) {
    return this.cashService.getSessionById(tenantId, sessionId);
  }

  @Post('open')
  @HttpCode(HttpStatus.CREATED)
  open(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: OpenCashDto,
  ) {
    return this.cashService.openSession(tenantId, user.userId, dto);
  }

  @Post('movement')
  @HttpCode(HttpStatus.CREATED)
  addMovement(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: CashMovementDto,
  ) {
    return this.cashService.addMovement(tenantId, user.userId, dto);
  }

  @Post('close')
  @HttpCode(HttpStatus.OK)
  close(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: CloseCashDto,
  ) {
    return this.cashService.closeSession(tenantId, user.userId, dto);
  }
}
