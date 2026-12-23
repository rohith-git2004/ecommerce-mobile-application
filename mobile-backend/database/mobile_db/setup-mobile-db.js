const fs = require('fs');
const path = require('path');
module.paths.push(path.join(__dirname, '..', '..', 'node_modules'));
const sql = require('mssql');

const envPath = path.join(__dirname, '..', '..', '.env');
require('dotenv').config({ path: envPath });

const FILES = [
  '01_create_database.sql',
  '02_admin_tables.sql',
  '02b_masters_migration.sql',
  '02c_tax_periods_migration.sql',
  '02d_profile_checkout_settings_migration.sql',
  '03_erp_shop_tables.sql',
  '04_views.sql',
  '05_seed_data.sql',
];

// Minimal valid 1x1 colored PNG buffers so seeded ProductImages resolve to real image files
const SAMPLE_PNG_BASE64 = [
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkWPjfDwAEfQHzbpFsPDAAAAAASUVORK5CYII=',
];

function ensureSampleImages() {
  const uploadDir = path.join(__dirname, '..', '..', 'uploads', 'products');
  fs.mkdirSync(uploadDir, { recursive: true });
  SAMPLE_PNG_BASE64.forEach((b64, idx) => {
    const file = path.join(uploadDir, `sample-${idx + 1}.png`);
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, Buffer.from(b64, 'base64'));
    }
  });
  console.log(`Sample product images ready in ${uploadDir}`);
}

async function run({ dropFirst = false } = {}) {
  ensureSampleImages();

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
    if (dropFirst) {
      console.log('Dropping existing MobileDB (if any)...');
      await pool.request().batch(`
        IF EXISTS (SELECT 1 FROM sys.databases WHERE name = N'MobileDB')
        BEGIN
          ALTER DATABASE [MobileDB] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
          DROP DATABASE [MobileDB];
        END
      `);
    }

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
        (SELECT COUNT(*) FROM [MobileDB].INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE') AS tableCount,
        (SELECT COUNT(*) FROM [MobileDB].INFORMATION_SCHEMA.VIEWS) AS viewCount,
        (SELECT COUNT(*) FROM [MobileDB].dbo.TblHUserHead) AS appUsers,
        (SELECT COUNT(*) FROM [MobileDB].dbo.TblHProdMaster) AS shopProducts,
        (SELECT COUNT(*) FROM [MobileDB].dbo.TblTransDetail) AS erpTransactions,
        (SELECT COUNT(*) FROM [MobileDB].dbo.TblDInvAlloc) AS outstandingBills,
        (SELECT COUNT(*) FROM [MobileDB].dbo.Products) AS adminProducts,
        (SELECT COUNT(*) FROM [MobileDB].dbo.ProductImages) AS productImages,
        (SELECT COUNT(*) FROM [MobileDB].dbo.Customers) AS customers,
        (SELECT COUNT(*) FROM [MobileDB].dbo.Orders) AS orders
    `);
    console.log('Fresh MobileDB ready:', check.recordset[0]);
  } finally {
    await pool.close();
  }
}

const dropFirst = process.argv.includes('--reset');
run({ dropFirst }).catch((err) => {
  console.error('MobileDB setup failed:', err.message);
  process.exit(1);
});
