import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DbService } from '../../../common/db.service';
import { FieldDef, TableDef } from '../tables/table.types';
import { TABLES } from '../tables';
import { CubeService } from './cube.service';

export interface Filter {
  from?: string;                      // yyyy-mm-dd
  to?: string;
  where?: Record<string, string>;     // dimension key -> value
}

@Injectable()
export class TableService {
  constructor(private db: DbService, private cube: CubeService) {}

  private plain(f: Filter = {}) { return !f.from && !f.to && !Object.keys(f.where || {}).length; }

  names() { return Object.keys(TABLES).map((k) => ({ k, n: TABLES[k].label })); }

  def(name: string): TableDef {
    const d = TABLES[(name || '').toLowerCase()];
    if (!d) throw new NotFoundException(`Unknown table '${name}'`);
    return d;
  }

  // Fields offered in the Chart Builder (fields marked hide: true are left out)
  fields(name: string) {
    return this.def(name).fields.filter((f) => !f.hide).map((f) => ({ k: f.key, n: f.label, t: f.type }));
  }

  // Builds WHERE from from/to dates and dimension values. Values are always parameters.
  private where(d: TableDef, f: Filter = {}) {
    const parts: string[] = [];
    const p: Record<string, any> = {};
    if (f.from && d.dateColumn) { parts.push(`${d.dateColumn} >= @from`); p.from = f.from; }
    if (f.to && d.dateColumn) { parts.push(`${d.dateColumn} <= @to`); p.to = f.to; }
    Object.keys(f.where || {}).forEach((k, i) => {
      const fd = d.fields.find((x) => x.key === k && x.type === 'd');
      if (!fd) throw new BadRequestException(`Unknown filter '${k}'`);
      parts.push(`${fd.column} = @w${i}`);
      p['w' + i] = f.where![k];
    });
    return { sql: parts.length ? ' WHERE ' + parts.join(' AND ') : '', p };
  }

  // Totals of the chosen measures (all measures when none are named), keyed by field key
  async summary(name: string, measures: string[] = [], f: Filter = {}) {
    const d = this.def(name);
    if (this.plain(f)) {                       // answered from memory (see cube.service.ts)
      const cube = await this.cube.ready(name);
      const t = this.cube.totals(cube, name, measures);
      if (Object.keys(t).length && (!measures.length || measures.every((k) => k in t))) return t;
    }
    const ms = d.fields.filter((x) => x.type === 'm' && (!measures.length || measures.includes(x.key)));
    if (!ms.length) throw new BadRequestException('Choose at least one measure');
    const w = this.where(d, f);
    const sel = ms.map((m) => `CAST(ISNULL(SUM(${m.column}),0) AS FLOAT) AS [${m.key}]`).join(', ');
    const r = await this.db.report(`SELECT ${sel} FROM ${d.table}${w.sql}`, w.p);
    return r[0];
  }

  // Group by one dimension, sum one or more measures
  async aggregate(name: string, dim: string, measures: string[], f: Filter = {}, limit?: number) {
    const d = this.def(name);
    if (this.plain(f)) {                       // answered from memory (see cube.service.ts)
      const cube = await this.cube.ready(name);
      const r = this.cube.aggregate(cube, name, dim, measures, limit);
      if (r) return r;
    }
    const dd = d.fields.find((x) => x.key === dim && x.type === 'd');
    const ms = (measures || [])
      .slice(0, 6)
      .map((k) => d.fields.find((x) => x.key === k && x.type === 'm'))
      .filter(Boolean) as FieldDef[];
    if (!dd || !ms.length) throw new BadRequestException('Choose one dimension and at least one measure');

    const sel = ms.map((m, i) => `CAST(SUM(${m.column}) AS FLOAT) AS m${i}`).join(', ');
    const order = dd.orderBy ? dd.orderBy + (dd.recent ? ' DESC' : '') : 'm0 DESC';
    const n = Math.min(Math.max(+(limit || 0) || (dd.recent ? 24 : 20), 1), 200);
    const w = this.where(d, f);
    let rows = await this.db.report(
      `SELECT TOP (${n}) ${dd.column} AS label, ${sel} FROM ${d.table}${w.sql} GROUP BY ${dd.column} ORDER BY ${order}`,
      w.p,
    );
    if (dd.recent) rows = [...rows].reverse(); // latest rows kept, shown oldest to newest
    return {
      labels: rows.map((r) => r.label),
      series: ms.map((_, i) => rows.map((r) => Math.round(r['m' + i] || 0))),
    };
  }

  // Plain rows for report grids (all columns listed in the table file)
  async rows(name: string, top = 200, f: Filter = {}) {
    const d = this.def(name);
    const n = Math.min(Math.max(+top || 200, 1), 1000);
    const cols = d.fields.map((x) => `${x.column} AS [${x.key}]`).join(', ');
    const w = this.where(d, f);
    return this.db.report(`SELECT TOP (${n}) ${cols} FROM ${d.table}${w.sql}`, w.p);
  }

  // Distinct values of one dimension with row counts (to see real names, e.g. voucher types)
  async values(name: string, key: string) {
    const d = this.def(name);
    const dd = d.fields.find((x) => x.key === key && x.type === 'd');
    if (!dd) throw new BadRequestException(`Unknown field '${key}'`);
    return this.db.report(`SELECT TOP (200) ${dd.column} AS value, COUNT(*) AS cnt FROM ${d.table} GROUP BY ${dd.column} ORDER BY COUNT(*) DESC`);
  }
}
