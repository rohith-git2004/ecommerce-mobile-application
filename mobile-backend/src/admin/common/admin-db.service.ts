import { Injectable, OnModuleInit } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as sql from 'mssql';

@Injectable()
export class AdminDbService implements OnModuleInit {
  private pool: sql.ConnectionPool | null = null;
  private poolPromise: Promise<sql.ConnectionPool> | null = null;

  async onModuleInit() {
    try {
      await this.getPool();
      await this.bootstrapAdmin();
    } catch (err: any) {
      console.warn(`AdminDbService init warning (${process.env.ADMIN_DB_NAME || 'ERP_ADMIN_PORTAL'}): ${err?.message}`);
    }
  }

  async getPool(): Promise<sql.ConnectionPool> {
    if (this.pool?.connected) return this.pool;
    if (!this.poolPromise) {
      const cfg: sql.config = {
        server: process.env.DB_SERVER || 'localhost',
        port: +(process.env.DB_PORT || 1433),
        database: process.env.ADMIN_DB_NAME || 'ERP_ADMIN_PORTAL',
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        options: {
          encrypt: process.env.DB_ENCRYPT === 'true',
          trustServerCertificate: true,
        },
        pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
        requestTimeout: 60000,
      };
      this.poolPromise = new sql.ConnectionPool(cfg)
        .connect()
        .then((p) => {
          this.pool = p;
          console.log(`Admin Portal DB connected: ${cfg.server}/${cfg.database}`);
          return p;
        })
        .catch((err) => {
          this.poolPromise = null;
          throw err;
        });
    }
    return this.poolPromise;
  }

  async query(text: string, params: Record<string, any> = {}) {
    const pool = await this.getPool();
    const req = pool.request();
    for (const [k, v] of Object.entries(params)) {
      req.input(k, v);
    }
    return req.query(text);
  }

  async withTransaction<T>(work: (tx: sql.Transaction) => Promise<T>): Promise<T> {
    const pool = await this.getPool();
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      const res = await work(tx);
      await tx.commit();
      return res;
    } catch (err) {
      try {
        await tx.rollback();
      } catch {}
      throw err;
    }
  }

  private async bootstrapAdmin() {
    const existing = await this.query('SELECT COUNT(*) AS cnt FROM dbo.AdminUsers');
    if ((existing.recordset[0]?.cnt || 0) > 0) return;

    const email = (process.env.ADMIN_EMAIL || 'admin@euroclouderp.com').trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || 'Admin@2026!';
    const fullName = (process.env.ADMIN_NAME || 'Portal Administrator').trim();
    const passwordHash = await bcrypt.hash(password, 12);

    await this.query(
      `INSERT INTO dbo.AdminUsers (FullName, Email, PasswordHash, Role, IsActive)
       VALUES (@fullName, @email, @passwordHash, 'SuperAdmin', 1)`,
      { fullName, email, passwordHash },
    );
    console.log(`Initial AdminUser bootstrapped: ${email}`);
  }
}
