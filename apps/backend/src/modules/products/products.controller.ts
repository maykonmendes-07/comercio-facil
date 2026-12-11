import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { AdjustLossDto } from './dto/adjust-loss.dto';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('products')
@UseGuards(TenantAuthGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @Roles('GERENCIADOR', 'OWNER')
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentTenant() tenantId: string,
    @Body() dto: CreateProductDto,
  ) {
    return this.productsService.create(tenantId, dto);
  }

  @Get('losses/report')
  @Roles('GERENCIADOR', 'OWNER')
  getLossesReport(
    @CurrentTenant() tenantId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('productId') productId?: string,
  ) {
    return this.productsService.getLossesReport(tenantId, { startDate, endDate, productId });
  }

  @Post(':id/adjust-loss')
  @Roles('GERENCIADOR', 'OWNER')
  @HttpCode(HttpStatus.OK)
  adjustLoss(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @Body() dto: AdjustLossDto,
  ) {
    return this.productsService.adjustLoss(tenantId, id, dto);
  }

  @Get()
  findAll(
    @CurrentTenant() tenantId: string,
    @Query('search') search?: string,
  ) {
    return this.productsService.findAll(tenantId, search);
  }

  @Get(':id')
  findOne(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.productsService.findOne(tenantId, id);
  }

  @Patch(':id')
  @Roles('GERENCIADOR', 'OWNER')
  update(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @Roles('GERENCIADOR', 'OWNER')
  remove(
    @CurrentTenant() tenantId: string,
    @Param('id') id: string,
  ) {
    return this.productsService.delete(tenantId, id);
  }
}
