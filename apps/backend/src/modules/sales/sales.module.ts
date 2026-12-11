import { Module } from '@nestjs/common';
import { SalesService } from './sales.service';
import { SalesController } from './sales.controller';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';

@Module({
  controllers: [SalesController],
  providers: [SalesService, TenantAuthGuard],
  exports: [SalesService],
})
export class SalesModule {}
