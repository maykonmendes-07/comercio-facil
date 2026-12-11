import { Module } from '@nestjs/common';
import { CashService } from './cash.service';
import { CashController } from './cash.controller';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';

@Module({
  controllers: [CashController],
  providers: [CashService, TenantAuthGuard],
  exports: [CashService],
})
export class CashModule {}
