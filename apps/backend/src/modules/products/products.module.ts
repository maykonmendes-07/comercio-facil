import { Module } from '@nestjs/common';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';

@Module({
  controllers: [ProductsController],
  providers: [ProductsService, TenantAuthGuard],
  exports: [ProductsService],
})
export class ProductsModule {}
