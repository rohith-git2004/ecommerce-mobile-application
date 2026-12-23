import '../config/load-env';
import { Injectable, OnModuleInit } from '@nestjs/common';
import * as sql from 'mssql';

export function dbConfig(): sql.config {
  return {
    server: process.env.DB_SERVER || 'localhost',
    port: +(process.env.DB_PORT || 1433),
    database: process.env.DB_NAME || 'ERP_SALES',
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    options: { encrypt: process.env.DB_ENCRYPT === 'true', trustServerCertificate: true },
    requestTimeout: +(process.env.DB_TIMEOUT || 900000),
    connectionTimeout: 15000,
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
  };
}

const CACHE_TTL = () => +(process.env.CACHE_TTL || 300000); // how long a report result is reused (ms)
const PARALLEL = () => +(process.env.DB_PARALLEL || 2);     // heavy report queries running at once
const MAX_CACHED = 300;

@Injectable()
export class DbService implements OnModuleInit {
  pool: sql.ConnectionPool;

  private cache = new Map<string, { at: number; rows: any[] }>();
  private running = new Map<string, Promise<any[]>>();
  private active = 0;
  private waiting: Array<() => void> = [];

  async onModuleInit() {
    this.pool = await new sql.ConnectionPool(dbConfig()).connect();
    console.log('SQL Server connected: ' + process.env.DB_SERVER + '/' + (process.env.DB_NAME || 'ERP_SALES'));
    await this.checkTables();
  }

  // Always pass user values as params (@name) so SQL injection is not possible
  async query(text: string, params: Record<string, any> = {}) {
    const req = this.pool.request();
    for (const k of Object.keys(params)) req.input(k, params[k]);
    const res = await req.query(text);
    return res.recordset || [];
  }

  // For charts and reports. Same question twice = answered from memory (CACHE_TTL),
  // the same question asked at the same moment = one query only, and only a few
  // heavy queries run at the same time, so the database is never flooded.
  async report(text: string, params: Record<string, any> = {}, fresh = false): Promise<any[]> {
    const key = text + '|' + JSON.stringify(params);
    const hit = this.cache.get(key);
    if (!fresh && hit && Date.now() - hit.at < CACHE_TTL()) return hit.rows;

    let job = this.running.get(key);
    if (!job) {
      job = this.slot(() => this.run(text, params, +(process.env.DB_REPORT_TIMEOUT || 60000)))
        .then((rows) => {
          this.cache.set(key, { at: Date.now(), rows });
          if (this.cache.size > MAX_CACHED) this.cache.delete(this.cache.keys().next().value);
          return rows;
        })
        .finally(() => this.running.delete(key));
      this.running.set(key, job);
    }
    return job;
  }

  // One big query for the background data loader (no result cache, long time allowed)
  heavy(text: string, timeoutMs = +(process.env.CUBE_TIMEOUT || 900000)) {
    return this.slot(() => this.run(text, {}, timeoutMs));
  }

  // Read without waiting for other users' open transactions, give up after timeoutMs
  private async run(text: string, params: Record<string, any>, timeoutMs: number) {
    const t0 = Date.now();
    const req = this.pool.request();
    for (const k of Object.keys(params)) req.input(k, params[k]);
    const timer = setTimeout(() => req.cancel(), timeoutMs);
    try {
      const res = await req.query('SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;\n' + text);
      const ms = Date.now() - t0;
      if (ms > 5000) console.warn(`Slow report query (${ms} ms): ${text.replace(/\s+/g, ' ').slice(0, 160)}`);
      return res.recordset || [];
    } finally {
      clearTimeout(timer);
    }
  }

  // Lets only PARALLEL jobs run together; a finished job hands its place to the next one waiting
  private async slot<T>(job: () => Promise<T>): Promise<T> {
    if (this.active >= PARALLEL()) await new Promise<void>((go) => this.waiting.push(go));
    else this.active++;
    try {
      return await job();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active--;
    }
  }

  // At start-up: tell clearly if this database is not the real ERP database
  private async checkTables() {
    const need = ['TblHUserHead', 'TblTransDetail', 'TblDInvAlloc'];
    const r = await this.pool.request().query(
      `SELECT DB_NAME() AS db, SUSER_SNAME() AS login, SCHEMA_NAME() AS sch,
              (SELECT STRING_AGG(name, ',') FROM sys.tables WHERE name IN (${need.map((n) => `'${n}'`).join(',')})) AS found`,
    );
    const x = r.recordset[0];
    const have = (x.found || '').split(',').filter(Boolean);
    const miss = need.filter((n) => !have.includes(n));
    if (miss.length) {
      console.warn(`WARNING: database "${x.db}" (login ${x.login}) has no table: ${miss.join(', ')}. Set DB_NAME in backend/.env to the real ERP database.`);
    } else {
      console.log(`Database "${x.db}" has all the ERP tables.`);
    }
  }
}
