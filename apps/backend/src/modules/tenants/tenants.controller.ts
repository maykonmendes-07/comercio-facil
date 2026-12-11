import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { TenantsService } from './tenants.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { ProductsService } from '../products/products.service';
import { UsersService } from '../users/users.service';
import { CreateProductDto } from '../products/dto/create-product.dto';
import { UpdateProductDto } from '../products/dto/update-product.dto';
import { CreateCashierDto } from '../users/dto/create-cashier.dto';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('tenants')
@UseGuards(TenantAuthGuard)
export class TenantsController {
  constructor(
    private readonly tenantsService: TenantsService,
    private readonly productsService: ProductsService,
    private readonly usersService: UsersService,
  ) {}

  /**
   * Consulta os dados do comércio atual do Gerenciador ou Dev
   */
  @Get('my-store')
  @Roles('GERENCIADOR', 'OWNER')
  getMyStore(@CurrentTenant() tenantId: string) {
    return this.tenantsService.getMyStore(tenantId);
  }

  /**
   * Atualização cadastral do comércio pelo Gerenciador
   */
  @Patch('my-store')
  @Roles('GERENCIADOR', 'OWNER')
  @HttpCode(HttpStatus.OK)
  updateMyStore(
    @CurrentTenant() tenantId: string,
    @Body() dto: UpdateTenantDto,
  ) {
    return this.tenantsService.updateMyStore(tenantId, dto);
  }

  /**
   * DEV: Cadastra um novo comércio com seu usuário Gerenciador inicial
   */
  @Post()
  @Roles('DEV')
  @HttpCode(HttpStatus.CREATED)
  createTenant(@Body() dto: CreateTenantDto) {
    return this.tenantsService.createTenantWithManager(dto);
  }

  /**
   * DEV: Lista todos os comércios da plataforma com resumo gerencial
   */
  @Get()
  @Roles('DEV')
  findAll() {
    return this.tenantsService.findAllTenants();
  }

  /**
   * DEV: Retorna detalhes de um comércio específico
   */
  @Get(':id')
  @Roles('DEV')
  findOne(@Param('id') id: string) {
    return this.tenantsService.getTenantDetails(id);
  }

  /**
   * DEV: Atualiza qualquer comércio da plataforma
   */
  @Patch(':id')
  @Roles('DEV')
  @HttpCode(HttpStatus.OK)
  updateTenant(
    @Param('id') id: string,
    @Body() dto: UpdateTenantDto,
  ) {
    return this.tenantsService.updateMyStore(id, dto);
  }

  /**
   * DEV: Consulta informações administrativas necessárias ao suporte técnico (auditado)
   */
  @Get(':id/support')
  @Roles('DEV')
  getSupportOverview(
    @Param('id') id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.tenantsService.getSupportOverview(id, {
      id: user.userId,
      name: user.name,
      role: user.role,
    });
  }

  /**
   * DEV: Lista todos os usuários (gerentes e caixas) vinculados a um comércio
   */
  @Get(':id/members')
  @Roles('DEV')
  findTenantMembers(@Param('id') id: string) {
    return this.tenantsService.findTenantMembers(id);
  }

  /**
   * DEV: Altera o estado da conta (ATIVO, SUSPENSO ou DESATIVADO) de forma explícita e auditada
   */
  @Patch(':id/status')
  @Roles('DEV')
  @HttpCode(HttpStatus.OK)
  setTenantStatus(
    @Param('id') id: string,
    @Body() body: { status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'; reason?: string },
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.tenantsService.setTenantStatus(
      id,
      body.status,
      { id: user.userId, name: user.name, role: user.role },
      body.reason,
    );
  }

  /**
   * DEV: Ativa ou bloqueia/desativa um comércio da plataforma (auditado)
   */
  @Patch(':id/toggle-status')
  @Roles('DEV')
  @HttpCode(HttpStatus.OK)
  toggleStatus(
    @Param('id') id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.tenantsService.toggleTenantStatus(id, {
      id: user.userId,
      name: user.name,
      role: user.role,
    });
  }

  /**
   * DEV: Deleta um comércio e todos os registros associados em cascata (auditado)
   */
  @Delete(':id')
  @Roles('DEV')
  @HttpCode(HttpStatus.OK)
  deleteTenant(
    @Param('id') id: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.tenantsService.deleteTenant(id, {
      id: user.userId,
      name: user.name,
      role: user.role,
    });
  }

  // --- SUB-RECURSOS DO COMÉRCIO PARA GESTÃO COMPLETA PELO DEV ---

  /**
   * DEV: Lista todos os produtos de um comércio específico
   */
  @Get(':id/products')
  @Roles('DEV')
  findTenantProducts(@Param('id') id: string) {
    return this.productsService.findAll(id);
  }

  /**
   * DEV: Cadastra um novo produto para um comércio específico
   */
  @Post(':id/products')
  @Roles('DEV')
  @HttpCode(HttpStatus.CREATED)
  createTenantProduct(
    @Param('id') id: string,
    @Body() dto: CreateProductDto,
  ) {
    return this.productsService.create(id, dto);
  }

  /**
   * DEV: Edita um produto de um comércio específico
   */
  @Patch(':id/products/:productId')
  @Roles('DEV')
  @HttpCode(HttpStatus.OK)
  updateTenantProduct(
    @Param('id') id: string,
    @Param('productId') productId: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(id, productId, dto);
  }

  /**
   * DEV: Deleta um produto de um comércio específico
   */
  @Delete(':id/products/:productId')
  @Roles('DEV')
  @HttpCode(HttpStatus.OK)
  deleteTenantProduct(
    @Param('id') id: string,
    @Param('productId') productId: string,
  ) {
    return this.productsService.delete(id, productId);
  }

  /**
   * DEV: Lista operadores de caixa de um comércio específico
   */
  @Get(':id/cashiers')
  @Roles('DEV')
  findTenantCashiers(@Param('id') id: string) {
    return this.usersService.findTeamMembers(id, false);
  }

  /**
   * DEV: Cria operador de caixa para um comércio específico
   */
  @Post(':id/cashiers')
  @Roles('DEV')
  @HttpCode(HttpStatus.CREATED)
  createTenantCashier(
    @Param('id') id: string,
    @Body() dto: CreateCashierDto,
  ) {
    return this.usersService.createCashier(id, dto);
  }
}
