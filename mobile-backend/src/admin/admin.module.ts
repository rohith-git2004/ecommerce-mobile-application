import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module';
import { AdminDbService } from './common/admin-db.service';
import { AdminJwtGuard } from './common/admin-jwt.guard';
import { AdminAuthController } from './auth/admin-auth.controller';
import { AdminDashboardController } from './dashboard/admin-dashboard.controller';
import { AdminProductsController } from './products/admin-products.controller';
import { AdminOrdersController } from './orders/admin-orders.controller';
import { AdminPaymentsController } from './payments/admin-payments.controller';
import { AdminCustomersController } from './customers/admin-customers.controller';
import { AdminReportsController } from './reports/admin-reports.controller';
import { AdminSettingsController } from './settings/admin-settings.controller';
import { AdminMastersController } from './masters/admin-masters.controller';
import { DataController } from './erp/data/data.controller';
import { CubeService } from './erp/data/cube.service';
import { TableService } from './erp/data/table.service';
import { DashboardService } from './erp/data/dashboard.service';
import { AiController } from './erp/ai/ai.controller';
import { AiService } from './erp/ai/ai.service';

@Module({
  imports: [UserModule],
  controllers: [
    AdminAuthController,
    AdminDashboardController,
    AdminProductsController,
    AdminOrdersController,
    AdminPaymentsController,
    AdminCustomersController,
    AdminReportsController,
    AdminSettingsController,
    AdminMastersController,
    DataController,
    AiController,
  ],
  providers: [
    AdminDbService,
    AdminJwtGuard,
    CubeService,
    TableService,
    DashboardService,
    AiService,
  ],
})
export class AdminModule {}
