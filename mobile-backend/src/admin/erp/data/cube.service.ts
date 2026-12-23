import { Injectable, InternalServerErrorException, OnApplicationBootstrap, ServiceUnavailableException } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { APP_ROOT } from '../../../config/load-env';
import { DbService } from '../../../common/db.service';
import { TABLES } from '../tables';
import { TableDef } from '../tables/table.types';

// WHY THIS EXISTS
// The ERP tables are big. Running a new SQL query for every chart is too slow.
// So the server reads each table ONCE in the background and keeps small totals in memory:
//   for every dimension (month, customer, region ...)  ->  the total of every measure.
// Every chart, KPI box and Chart Builder click is then answered from memory in milliseconds.
// The totals are saved to disk too, so after a server restart the app is instant again,
// and they are refreshed in the background every CUBE_EVERY ms (default 10 minutes).

interface Row { l: string | null; v: number[]; }
export interface Cube {
  at: number;                       // when it was loaded
  measures: string[];               // keys of the stored measures (order of the numbers in v)
  total: number[];                  // grand total of every measure
  dims: Record<string, Row[]>;      // dimension key -> its values
}

const NAMES = ['outstanding', 'transactions']; // small table first, big table second
const FOLDER = join(APP_ROOT, '.cache'); // outside dist: kept when dist is replaced

@Injectable()
export class CubeService implements OnApplicationBootstrap {
  private cubes = new Map<string, Cube>();
  private errors = new Map<string, { msg: string; at: number }>();
  private job?: Promise<void>;

  constructor(private db: DbService) {}

  onApplicationBootstrap() {
    for (const n of NAMES) this.load(n);         // instant start from the last saved copy
    this.rebuild();                              // then refresh in the background
    setInterval(() => this.rebuild(), +(process.env.CUBE_EVERY || 600000)).unref();
  }

  peek(name: string) { return this.cubes.get(name); }

  // The cube, or "please wait" while the first load is still running (the app retries by itself)
  async ready(name: string): Promise<Cube> {
    const c = this.cubes.get(name);
    if (c) return c;
    const err = this.errors.get(name);
    if (err && Date.now() - err.at < 30000) throw new InternalServerErrorException(err.msg);
    this.rebuild();
    throw new ServiceUnavailableException('Preparing data');
  }

  // Reads every table again. If one is already running, the same run is shared.
  rebuild(): Promise<void> {
    if (!this.job) {
      this.job = (async () => {
        for (const name of NAMES) {
          try {
            const t0 = Date.now();
            const cube = await this.build(name);
            this.cubes.set(name, cube);
            this.errors.delete(name);
            this.save(name, cube);
            console.log(`Data '${name}' loaded in ${Math.round((Date.now() - t0) / 1000)} s`);
          } catch (e: any) {
            const msg = String(e?.message || e);
            this.errors.set(name, { msg, at: Date.now() });
            console.error(`Data '${name}' failed:`, msg);
          }
        }
      })().finally(() => (this.job = undefined));
    }
    return this.job;
  }

  // ---- answers from memory -------------------------------------------------------------

  totals(cube: Cube, name: string, keys: string[]): Record<string, number> {
    const d = TABLES[name];
    const out: Record<string, number> = {};
    const all = keys.length ? keys : d.fields.filter((f) => f.type === 'm' && !f.hide).map((f) => f.key);
    for (const k of all) {
      const get = this.reader(cube, d, k);
      if (get) out[k] = get(cube.total);
    }
    return out;
  }

  // Same result as the SQL "group by one dimension, sum measures"; null = not stored, use SQL
  aggregate(cube: Cube, name: string, dim: string, measures: string[], limit?: number) {
    const d = TABLES[name];
    const dd = d.fields.find((f) => f.key === dim && f.type === 'd');
    const rows = cube.dims[dim];
    const gets = (measures || []).slice(0, 6).map((k) => this.reader(cube, d, k));
    if (!dd || !rows || !gets.length || gets.some((g) => !g)) return null;

    const n = Math.min(Math.max(+(limit || 0) || (dd.recent ? 24 : 20), 1), 200);
    let list = rows.slice();
    if (dd.recent) {
      list = list.filter((r) => r.l != null).sort((a, b) => (a.l! < b.l! ? 1 : -1)).slice(0, n).reverse(); // latest n, oldest first
    } else if (dd.order) {
      const at = (r: Row) => { const i = dd.order!.indexOf(String(r.l)); return i < 0 ? 99 : i; };
      list = list.sort((a, b) => at(a) - at(b)).slice(0, n);
    } else {
      const first = gets[0]!;
      list = list.sort((a, b) => first(b.v) - first(a.v)).slice(0, n);
    }
    return {
      labels: list.map((r) => r.l as string),
      series: gets.map((g) => list.map((r) => Math.round(g!(r.v) || 0))),
    };
  }

  // value of one measure from the stored numbers (profit = sales - purchase is worked out here)
  private reader(cube: Cube, d: TableDef, key: string): ((v: number[]) => number) | null {
    const f = d.fields.find((x) => x.key === key && x.type === 'm');
    if (!f) return null;
    if (f.minus) {
      const a = this.reader(cube, d, f.minus[0]);
      const b = this.reader(cube, d, f.minus[1]);
      return a && b ? (v) => a(v) - b(v) : null;
    }
    const i = cube.measures.indexOf(key);
    return i < 0 ? null : (v) => v[i] || 0;
  }

  // ---- reading the database ------------------------------------------------------------

  private async build(name: string): Promise<Cube> {
    const d = TABLES[name];
    const dims = d.fields.filter((f) => f.type === 'd' && !f.hide);
    const ms = d.fields.filter((f) => f.type === 'm' && !f.minus && !f.hide);
    const sums = ms.map((m, i) => `CAST(ISNULL(SUM(${m.column}),0) AS FLOAT) AS m${i}`).join(', ');
    const nums = (r: any) => ms.map((_, i) => +r['m' + i] || 0);
    const cube: Cube = { at: Date.now(), measures: ms.map((m) => m.key), total: [], dims: {} };
    dims.forEach((x) => (cube.dims[x.key] = []));

    try {
      // best way: ONE pass over the table gives every total at once
      const sets = [...dims.map((x) => `(${x.column})`), '()'].join(', ');
      const g = dims.map((x, i) => `GROUPING(${x.column}) AS g${i}`).join(', ');
      const c = dims.map((x, i) => `${x.column} AS d${i}`).join(', ');
      const rows = await this.db.heavy(`SELECT ${g}, ${c}, ${sums} FROM ${d.table} GROUP BY GROUPING SETS (${sets})`);
      for (const r of rows) {
        const i = dims.findIndex((_, k) => r['g' + k] === 0 || r['g' + k] === false);
        if (i < 0) cube.total = nums(r);
        else cube.dims[dims[i].key].push({ l: r['d' + i], v: nums(r) });
      }
    } catch (e: any) {
      if (/cancel|timeout/i.test(String(e?.message))) throw e;
      console.warn(`Data '${name}': one-pass load not possible (${e?.message}). Loading one dimension at a time.`);
      cube.dims = {};
      for (const x of dims) {
        const rows = await this.db.heavy(`SELECT ${x.column} AS d0, ${sums} FROM ${d.table} GROUP BY ${x.column}`);
        cube.dims[x.key] = rows.map((r: any) => ({ l: r.d0, v: nums(r) }));
      }
      cube.total = nums((await this.db.heavy(`SELECT ${sums} FROM ${d.table}`))[0] || {});
    }
    if (!cube.total.length) cube.total = ms.map(() => 0);
    cube.at = Date.now();
    return cube;
  }

  // ---- saved copy on disk ----------------------------------------------------------------

  private save(name: string, cube: Cube) {
    try {
      if (!existsSync(FOLDER)) mkdirSync(FOLDER, { recursive: true });
      writeFileSync(join(FOLDER, `data-${name}.json`), JSON.stringify(cube));
    } catch {}
  }

  private load(name: string) {
    try {
      const file = join(FOLDER, `data-${name}.json`);
      if (existsSync(file)) this.cubes.set(name, JSON.parse(readFileSync(file, 'utf8')));
    } catch {}
  }
}