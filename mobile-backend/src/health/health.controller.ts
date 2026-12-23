import { Controller, Get } from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { APP_ROOT } from '../config/load-env';
import { DbService } from '../common/db.service';

function readJson(file: string): any {
  try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null; } catch { return null; }
}

// Open (no login) - used after every update to see that the NEW dist is the one running.
//   GET /api/health  ->  { status, version, builtAt, db, uptimeSec ... }
@Controller('api/health')
export class HealthController {
  private pkg = readJson(join(APP_ROOT, 'package.json'));
  private build = readJson(join(__dirname, '..', 'build-info.json')); // written by "npm run release"

  constructor(private db: DbService) {}

  @Get()
  health() {
    return {
      status: 'ok',
      app: this.pkg?.name || 'mobile-backend',
      version: this.pkg?.version || null,
      builtAt: this.build?.builtAt || 'not a release build',
      env: process.env.NODE_ENV || 'development',
      db: this.db.pool?.connected ? 'connected' : 'not connected',
      uptimeSec: Math.round(process.uptime()),
    };
  }
}
