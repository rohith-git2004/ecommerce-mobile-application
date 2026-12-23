import { checkEnv, APP_ROOT } from './config/load-env'; // must be the first import: loads .env from the app folder
import { NestFactory } from '@nestjs/core';
import * as express from 'express';
import { join } from 'path';
import { AppModule } from './app.module';
import { DbErrorFilter } from './common/db-error.filter';

async function bootstrap() {
  checkEnv();
  const app = await NestFactory.create(AppModule);
  // CORS_ORIGINS in .env = the websites allowed to call the API (empty = everyone)
  const origins = (process.env.CORS_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean);
  app.enableCors(origins.length ? { origin: origins } : {});
  app.use('/uploads', express.static(join(APP_ROOT, 'uploads')));
  app.useGlobalFilters(new DbErrorFilter());
  const port = +(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0'; // 127.0.0.1 = only nginx on the same server can reach it
  await app.listen(port, host);
  console.log(`EuroCloud mobile API running on http://${host}:${port}  (${process.env.NODE_ENV || 'development'})`);
}
bootstrap();
