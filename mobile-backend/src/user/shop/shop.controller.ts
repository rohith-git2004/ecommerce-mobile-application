import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../../common/jwt.guard';
import { ShopService } from './shop.service';

@UseGuards(JwtGuard)
@Controller('api/shop')
export class ShopController {
  constructor(private shop: ShopService) {}

  // ?q=text  ?brand=id  ?module=id  ?offset=60
  @Get('products')
  products(@Query('q') q?: string, @Query('brand') brand?: string,
           @Query('module') mod?: string, @Query('offset') offset?: string,
           @Query('manufacturer') maker?: string, @Query('code') code?: string,
           @Query('stock') stock?: string) {
    return this.shop.products(q, +(brand || 0) || 0, +(mod || 0) || 0, Math.max(0, +(offset || 0) || 0), +(maker || 0) || 0, code, stock);
  }

  @Post('quote')
  quote(@Body() b: { lines: any[] }) { return this.shop.quote(b.lines); }

  @Post('orders')
  create(@Req() req: any, @Body() b: { lines: any[]; deliveryAddress?: any }) {
    return this.shop.createOrder(+req.user.sub, b.lines, b.deliveryAddress);
  }

  @Get('orders')
  orders(@Req() req: any) { return this.shop.orders(+req.user.sub); }

  @Get('orders/:id')
  order(@Req() req: any, @Param('id') id: string) { return this.shop.order(+req.user.sub, +id || 0); }

  @Post('orders/:id/test-pay')
  pay(@Req() req: any, @Param('id') id: string) { return this.shop.testPay(+req.user.sub, +id || 0); }

  @Get('products/:id')
  one(@Param('id') id: string) { return this.shop.one(+id || 0); }

  @Get('brands')
  brands() { return this.shop.brands(); }

  @Get('manufacturers')
  manufacturers() { return this.shop.manufacturers(); }

  @Get('modules')
  modules() { return this.shop.modules(); }
}
