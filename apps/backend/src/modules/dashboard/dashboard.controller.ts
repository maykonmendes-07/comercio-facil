import { Controller, Get, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { TenantAuthGuard } from '../../common/guards/tenant-auth.guard';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('dashboard')
@UseGuards(TenantAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @Roles('GERENCIADOR', 'OWNER')
  async getSummary(@CurrentTenant() tenantId: string) {
    return this.dashboardService.getSummary(tenantId);
  }

  /**
   * DEV: Dashboard macro consolidado de todos os comércios da plataforma
   */
  @Get('dev-overview')
  @Roles('DEV')
  async getDevOverview() {
    return this.dashboardService.getDevOverview();
  }
}
