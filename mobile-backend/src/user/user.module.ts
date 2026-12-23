import { Module } from '@nestjs/common';
import { AuthController } from './auth/auth.controller';
import { ShopController } from './shop/shop.controller';
import { ShopService } from './shop/shop.service';

@Module({
  controllers: [AuthController, ShopController],
  providers: [ShopService],
  exports: [ShopService],
})
export class UserModule {}
