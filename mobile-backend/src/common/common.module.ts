import { Global, Module } from '@nestjs/common';
import { DbService } from './db.service';
import { JwtGuard } from './jwt.guard';

@Global()
@Module({
  providers: [DbService, JwtGuard],
  exports: [DbService, JwtGuard],
})
export class CommonModule {}
