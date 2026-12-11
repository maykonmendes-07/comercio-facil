import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ReceivablesService } from './receivables.service';
import { PayReceivableDto } from './dto/pay-receivable.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { PayCustomerDebtDto } from './dto/pay-customer-debt.dto';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ReceivableStatus } from '@prisma/client';

@Controller('receivables')
@UseGuards(TenantAuthGuard)
export class ReceivablesController {
  constructor(private readonly receivablesService: ReceivablesService) {}

  @Get()
  async listReceivables(
    @CurrentTenant() tenantId: string,
    @Query('customerId') customerId?: string,
    @Query('status') status?: ReceivableStatus,
  ) {
    return this.receivablesService.listReceivables(tenantId, customerId, status);
  }

  @Post('customers')
  @HttpCode(HttpStatus.CREATED)
  async createCustomer(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreateCustomerDto,
  ) {
    return this.receivablesService.createCustomer(tenantId, dto);
  }

  @Get('customers/:customerId/statement')
  async getCustomerStatement(
    @CurrentTenant() tenantId: string,
    @Param('customerId') customerId: string,
  ) {
    return this.receivablesService.getCustomerStatement(tenantId, customerId);
  }

  @Post('customers/:customerId/pay-debt')
  @HttpCode(HttpStatus.OK)
  async payCustomerDebt(
    @CurrentTenant() tenantId: string,
    @Param('customerId') customerId: string,
    @Body() dto: PayCustomerDebtDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.receivablesService.payCustomerDebt(tenantId, customerId, dto, userId);
  }

  @Get('customers')
  async listCustomers(@CurrentTenant() tenantId: string) {
    return this.receivablesService.listCustomers(tenantId);
  }

  @Post('customers/:customerId/anonymize')
  @Roles('GERENCIADOR', 'OWNER')
  @HttpCode(HttpStatus.OK)
  async anonymizeCustomer(
    @CurrentTenant() tenantId: string,
    @Param('customerId') customerId: string,
  ) {
    return this.receivablesService.anonymizeCustomer(tenantId, customerId);
  }

  @Get(':id')
  async getReceivableById(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.receivablesService.getReceivableById(tenantId, id);
  }

  @Post(':id/payments')
  @HttpCode(HttpStatus.OK)
  async payReceivable(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @Body() dto: PayReceivableDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.receivablesService.payReceivable(tenantId, id, dto, userId);
  }
}

