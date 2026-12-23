import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../../../common/jwt.guard';
import { DashboardService } from './dashboard.service';
import { Filter, TableService } from './table.service';

// /api/data/dashboard                      first screen, everything in one call
// /api/data/<table>/fields | summary | aggregate | rows | values/<field>
@UseGuards(JwtGuard)
@Controller('api/data')
export class DataController {
  constructor(private tables: TableService, private dash: DashboardService) {}

  @Get('dashboard')
  dashboard(@Query('fresh') fresh?: string) { return this.dash.load(fresh === '1'); }

  @Get('tables')
  list() { return this.tables.names(); }

  @Get(':table/fields')
  fields(@Param('table') t: string) { return this.tables.fields(t); }

  @Post(':table/summary')
  summary(@Param('table') t: string, @Body() b: { measures?: string[] } & Filter) {
    return this.tables.summary(t, b.measures || [], b);
  }

  @Post(':table/aggregate')
  aggregate(@Param('table') t: string, @Body() b: { dim: string; measures: string[]; limit?: number } & Filter) {
    return this.tables.aggregate(t, b.dim, b.measures, b, b.limit);
  }

  @Get(':table/values/:field')
  values(@Param('table') t: string, @Param('field') f: string) { return this.tables.values(t, f); }

  @Get(':table/rows')
  rows(@Param('table') t: string, @Query('top') top?: string) { return this.tables.rows(t, +(top || 200)); }
}
