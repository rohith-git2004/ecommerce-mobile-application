import { TableDef } from './table.types';
import { TRANSACTIONS } from './transactions.table';
import { OUTSTANDING } from './outstanding.table';

// To add a table: create  xyz.table.ts  (copy transactions.table.ts), then add one line here.
// The name on the left is what the Angular side uses:  new TableApi(api, 'transactions')
export const TABLES: Record<string, TableDef> = {
  transactions: TRANSACTIONS,
  outstanding: OUTSTANDING,
};
