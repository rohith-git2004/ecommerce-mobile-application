import { config as loadDotenv } from 'dotenv';
import { existsSync } from 'fs';
import { join, resolve } from 'path';

// APP_ROOT = the folder that holds dist, .env, logs and .cache
//   AWS:    C:\mobile-backend            (dist is replaced on every update, everything else stays)
//   laptop: your project folder
// Found from the folder of the file that was actually launched ("node dist/main.js"), one level up -
// NOT from __dirname of this module, so it gives the right folder whether dist is many files
// (normal build) or one bundled file (customer / obfuscated build - see npm run build:customer).
export const APP_ROOT = resolve(require.main?.filename || process.argv[1] || __dirname, '..', '..');
export const ENV_FILE = process.env.ENV_FILE ? resolve(process.env.ENV_FILE) : join(APP_ROOT, '.env');

if (existsSync(ENV_FILE)) loadDotenv({ path: ENV_FILE });
else console.warn(`WARNING: config file not found: ${ENV_FILE}  (copy .env.example to .env)`);

// Stops the server with a clear message when the config is not usable.
// (A wrong config used to give only "Login failed for user ''" and a restart loop.)
export function checkEnv() {
  const e = process.env;
  const problems: string[] = [];
  if (!e.DB_USER) problems.push('DB_USER is empty');
  if (!e.DB_PASSWORD) problems.push('DB_PASSWORD is empty');
  if (!e.DB_SERVER) problems.push('DB_SERVER is empty');
  if (!e.DB_NAME) problems.push('DB_NAME is empty');
  const weak = !e.JWT_SECRET || ['change-me', 'dev-secret'].includes(e.JWT_SECRET) || e.JWT_SECRET.length < 32;
  if (weak && e.NODE_ENV === 'production') problems.push('JWT_SECRET must be a long random value (32+ characters)');
  if (weak && e.NODE_ENV !== 'production') console.warn('WARNING: set a long random JWT_SECRET in .env before going live.');
  if (problems.length) {
    console.error(`CONFIG ERROR in ${ENV_FILE}:\n  - ${problems.join('\n  - ')}`);
    process.exit(1);
  }
}
