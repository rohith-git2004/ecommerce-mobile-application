// Waits until the API answers, then prints what is running. Used by the .bat files.
// Exit code 0 = API is up, 1 = it did not start (read logs\err.log).
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const port = process.env.PORT || 3000;
const url = `http://127.0.0.1:${port}/api/health`;

(async () => {
  for (let i = 1; i <= 30; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) {
        const h = await r.json();
        console.log(`API is UP on port ${port}`);
        console.log(`  version : ${h.version}`);
        console.log(`  built   : ${h.builtAt}`);
        console.log(`  database: ${h.db}`);
        process.exit(0);
      }
    } catch {}
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  console.error(`API did not answer on ${url} after 30 seconds. Read logs\\err.log`);
  process.exit(1);
})();
