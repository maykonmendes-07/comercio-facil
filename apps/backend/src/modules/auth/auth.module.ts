import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';

@Module({
  controllers: [AuthController],
  providers: [AuthService, TenantAuthGuard],
  exports: [AuthService, TenantAuthGuard],
})
export class AuthModule {}
