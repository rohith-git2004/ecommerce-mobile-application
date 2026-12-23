import { Injectable } from '@angular/core';
import { ApiCache } from './api-cache';
import { TableApi } from './table-api';

// Open bills for A/R and A/P ageing (backend/src/tables/outstanding.table.ts)
@Injectable({ providedIn: 'root' })
export class OutstandingService extends TableApi {
  constructor(api: ApiCache) { super(api, 'outstanding'); }
}
