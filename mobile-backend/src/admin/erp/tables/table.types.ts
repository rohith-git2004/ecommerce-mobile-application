// One TableDef describes one table of the original ERP_SALES database.
// The app never sends column names. It sends field keys, and the key is looked up here.
export interface FieldDef {
  key: string;            // short name used by the app: 'month', 'net' ...
  label: string;          // name shown to the user
  column: string;         // real column (or SQL expression built from real columns)
  type: 'd' | 'm';        // d = dimension (group by), m = measure (sum)
  orderBy?: string;       // SQL used to sort a dimension (default: biggest first)
  recent?: boolean;       // time dimension: keep the latest rows, show oldest to newest
  minus?: [string, string]; // measure = first measure minus second (e.g. profit = sales - purchase)
  order?: string[];       // fixed display order of a dimension's values (e.g. ageing buckets)
  hide?: boolean;         // true = not offered in the Chart Builder list (still usable by the API)
}

export interface TableDef {
  label: string;          // name shown in the table picker
  table: string;          // real table or view name, e.g. 'dbo.TblTransDetail'
  dateColumn?: string;    // column used for from / to date filters
  fields: FieldDef[];
}
