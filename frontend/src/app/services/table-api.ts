import { ApiCache } from './api-cache';

export interface Field { k: string; n: string; t: 'd' | 'm'; }
export interface Aggregate { labels: string[]; series: number[][]; }

// Every table of the database is used through a small class like this one.
// Components never write URLs.  New table = new file of 4 lines (see transactions.service.ts).
export class TableApi {
  constructor(protected api: ApiCache, private table: string) {}

  private url(end: string) { return `/api/data/${this.table}/${end}`; }

  fields() { return this.api.load<Field[]>(this.url('fields')); }
  aggregate(dim: string, measures: string[], limit?: number) {
    return this.api.load<Aggregate>(this.url('aggregate'), { dim, measures, limit });
  }
  summary(measures: string[] = []) { return this.api.load<Record<string, number>>(this.url('summary'), { measures }); }
  rows(top = 200) { return this.api.load<any[]>(this.url('rows') + '?top=' + top); }
}
