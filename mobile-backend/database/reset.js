const fs = require('fs');
const path = require('path');
module.paths.push(path.join(__dirname, '..', 'node_modules'));
const sql = require('mssql');

const envPath = path.join(__dirname, '..', '.env');
require('dotenv').config({ path: envPath });

const FILES = [
  '01_create_database.sql',
  '02_create_tables.sql',
  '03_legacy_views.sql',
  '04_seed_data.sql',
];

async function reset() {
  const pool = await new sql.ConnectionPool({
    server: process.env.DB_SERVER || 'localhost',
    port: +(process.env.DB_PORT || 1433),
    database: 'master',
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    options: {
      encrypt: process.env.DB_ENCRYPT === 'true',
      trustServerCertificate: true,
    },
  }).connect();

  try {
    console.log('Dropping existing ERP_ADMIN_PORTAL (if any)...');
    await pool.request().batch(`
      IF EXISTS (SELECT 1 FROM sys.databases WHERE name = N'ERP_ADMIN_PORTAL')
      BEGIN
        ALTER DATABASE [ERP_ADMIN_PORTAL] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
        DROP DATABASE [ERP_ADMIN_PORTAL];
      END
    `);

    for (const file of FILES) {
      const full = path.join(__dirname, file);
      const raw = fs.readFileSync(full, 'utf8');
      const batches = raw.split(/^\s*GO\s*$/gim).map((b) => b.trim()).filter(Boolean);
      console.log(`Running ${file} (${batches.length} batches)...`);
      for (const batch of batches) {
        await pool.request().batch(batch);
      }
    }

    const check = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM [ERP_ADMIN_PORTAL].INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE') AS tableCount,
        (SELECT COUNT(*) FROM [ERP_ADMIN_PORTAL].INFORMATION_SCHEMA.VIEWS) AS viewCount,
        (SELECT COUNT(*) FROM [ERP_ADMIN_PORTAL].dbo.Products) AS products,
        (SELECT COUNT(*) FROM [ERP_ADMIN_PORTAL].dbo.Customers) AS customers,
        (SELECT COUNT(*) FROM [ERP_ADMIN_PORTAL].dbo.Orders) AS orders,
        (SELECT COUNT(*) FROM [ERP_ADMIN_PORTAL].dbo.vw_LegacySalesData) AS legacyRows
    `);
    console.log('Fresh ERP_ADMIN_PORTAL ready:', check.recordset[0]);
  } finally {
    await pool.close();
  }
}

reset().catch((err) => {
  console.error('Database reset failed:', err.message);
  process.exit(1);
});
