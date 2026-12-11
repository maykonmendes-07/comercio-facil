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
import { UsersService } from './users.service';
import { CreateCashierDto } from './dto/create-cashier.dto';
import { CreateManagerDto } from './dto/create-manager.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('users')
@UseGuards(TenantAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * Lista membros da equipe do comércio (Gerenciador/Owner vê seu time, Dev vê todos)
   */
  @Get()
  @Roles('GERENCIADOR', 'OWNER')
  findAll(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.usersService.findTeamMembers(tenantId, user.role === 'DEV');
  }

  /**
   * DEV: Cadastra um novo usuário Gerenciador para qualquer comércio
   */
  @Post('managers')
  @Roles('DEV')
  @HttpCode(HttpStatus.CREATED)
  createManager(@Body() dto: CreateManagerDto) {
    return this.usersService.createManager(dto);
  }

  /**
   * Gerenciador ou DEV: Cadastra um novo operador de caixa para seu comércio
   */
  @Post('cashiers')
  @Roles('GERENCIADOR', 'OWNER')
  @HttpCode(HttpStatus.CREATED)
  createCashier(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreateCashierDto,
  ) {
    return this.usersService.createCashier(tenantId, dto);
  }

  /**
   * Usuário autenticado (incluindo DEV): Atualiza o próprio perfil (e-mail e senha)
   */
  @Patch('me/profile')
  @HttpCode(HttpStatus.OK)
  updateProfile(
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.updateProfile(user.userId, dto);
  }

  /**
   * DEV ou Gerenciador: Edita nome, e-mail e senha de um usuário
   */
  @Patch(':id')
  @Roles('GERENCIADOR', 'OWNER')
  @HttpCode(HttpStatus.OK)
  updateUser(
    @CurrentTenant() tenantId: string,
    @Param('id') targetUserId: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.usersService.updateUser(
      targetUserId,
      dto,
      user.userId,
      user.role === 'DEV',
      tenantId,
    );
  }

  /**
   * DEV ou Gerenciador: Ativa ou desativa um usuário
   */
  @Patch(':id/toggle-status')
  @Roles('GERENCIADOR', 'OWNER')
  @HttpCode(HttpStatus.OK)
  toggleStatus(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') targetUserId: string,
  ) {
    return this.usersService.toggleStatus(
      tenantId,
      user.userId,
      targetUserId,
      user.role === 'DEV',
      { id: user.userId, name: user.name, role: user.role },
    );
  }

  /**
   * DEV ou Gerenciador: Redefine com segurança a senha de um usuário (auditado)
   */
  @Post(':id/reset-password')
  @Roles('GERENCIADOR', 'OWNER')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @CurrentTenant() tenantId: string,
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') targetUserId: string,
    @Body() dto: ResetPasswordDto,
  ) {
    return this.usersService.resetPassword(
      targetUserId,
      dto.newPassword,
      { id: user.userId, name: user.name, role: user.role },
      tenantId,
    );
  }

  /**
   * DEV ou Gerenciador: Deleta um usuário do sistema
   */
  @Delete(':id')
  @Roles('GERENCIADOR', 'OWNER')
  @HttpCode(HttpStatus.OK)
  deleteUser(
    @CurrentTenant() tenantId: string,
    @Param('id') targetUserId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.usersService.deleteUser(
      targetUserId,
      user.userId,
      user.role === 'DEV',
      tenantId,
      { id: user.userId, name: user.name, role: user.role },
    );
  }
}
