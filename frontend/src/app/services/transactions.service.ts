import { Injectable } from '@angular/core';
import { ApiCache } from './api-cache';
import { TableApi } from './table-api';

// Sales, purchases, receipts ... (backend/src/tables/transactions.table.ts)
@Injectable({ providedIn: 'root' })
export class TransactionsService extends TableApi {
  constructor(api: ApiCache) { super(api, 'transactions'); }
}
