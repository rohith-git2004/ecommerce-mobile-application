import { Injectable } from '@angular/core';
import { ApiCache } from './api-cache';
import { Aggregate } from './table-api';

export interface Dashboard {
  kpi: Partial<Record<'sales' | 'purchase' | 'profit' | 'recv' | 'pay', number>>;
  monthly: Aggregate | null;
  top: Aggregate | null;   // biggest groups by sales (Region, or Customer ... if Region is empty)
  topBy: string;           // name of that field, for the chart title
}

const PATH = '/api/data/dashboard';

// The first screen: boxes and both graphs arrive in a single call
@Injectable({ providedIn: 'root' })
export class DashboardService {
  constructor(private api: ApiCache) {}

  load() { return this.api.load<Dashboard>(PATH); }
  refresh() { return this.api.load<Dashboard>(PATH, undefined, true); }
  prefetch() { this.api.prefetch(PATH); }
}
