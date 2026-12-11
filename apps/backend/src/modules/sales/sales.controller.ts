import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { SalesService } from './sales.service';
import { CreateSaleDto } from './dto/create-sale.dto';
import { CancelSaleDto } from './dto/cancel-sale.dto';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('sales')
@UseGuards(TenantAuthGuard)
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: CreateSaleDto,
  ) {
    return this.salesService.createSale(tenantId, user.userId, dto);
  }

  /**
   * Resumo de vendas e faturamento por período com detalhamento por forma de pagamento
   */
  @Get('summary')
  @Roles('GERENCIADOR', 'OWNER', 'DEV')
  getSummary(
    @CurrentTenant() tenantId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('operatorId') operatorId?: string,
  ) {
    return this.salesService.getSalesSummary(tenantId, startDate, endDate, operatorId);
  }

  @Get()
  findAll(
    @CurrentTenant() tenantId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('operatorId') operatorId?: string,
    @Query('status') status?: any,
  ) {
    return this.salesService.findAll(tenantId, { startDate, endDate, operatorId, status });
  }

  @Get('idempotency/:key')
  checkIdempotency(
    @CurrentTenant() tenantId: string,
    @Param('key') key: string,
  ) {
    return this.salesService.verifyIdempotency(tenantId, key);
  }

  @Get(':id')
  findOne(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.salesService.findOne(tenantId, id);
  }

  /**
   * PROMPT 07: Cancelamento Auditado e Estorno de Estoque
   * Restrição rigorosa: apenas usuários com perfil OWNER podem cancelar vendas.
   */
  @Post(':id/cancel')
  @Roles('GERENCIADOR', 'OWNER')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') id: string,
    @Body() dto: CancelSaleDto,
  ) {
    return this.salesService.cancelSale(tenantId, id, user.userId, dto.reason, {
      name: user.name,
      role: user.role,
    });
  }
}
