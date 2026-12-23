// Called by setup-server.bat: writes .env from the answers typed there.
const fs = require('fs');
const crypto = require('crypto');
const e = process.env;
const q = (v) => (v.includes('"') ? '`' + v + '`' : '"' + v + '"'); // quotes keep # and spaces safe
const lines = [
  '# Server configuration - edit with Notepad, then restart:  C:\\nssm\\win64\\nssm.exe restart mobile-api',
  'NODE_ENV=production',
  'PORT=' + (e.APIPORT || '3000').trim(),
  'HOST=127.0.0.1',
  'CORS_ORIGINS=',
  'DB_SERVER=' + (e.DBSERVER || 'localhost').trim(),
  'DB_PORT=' + (e.DBPORT || '1433').trim(),
  'DB_NAME=' + (e.DBNAME || 'FAGEuroCloud').trim(),
  'DB_USER=' + q((e.DBUSER || '').trim()),
  'DB_PASSWORD=' + q(e.DBPASS || ''),
  'DB_ENCRYPT=false',
  'JWT_SECRET=' + crypto.randomBytes(48).toString('hex'), // new random secret, never shown
  'AUTH_MODE=auto',
  'SHOW_DB_ERRORS=false',
];
fs.writeFileSync('.env', lines.join('\r\n') + '\r\n');
