import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { CartService, stockOf } from '../shared/cart.service';
import { WishlistService } from '../shared/wishlist.service';

@Component({
  selector: 'app-wishlist-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './wishlist.page.html',
  styleUrls: ['../shared/common.css', './wishlist.page.css'],
})
export class WishlistPage {
  stock = stockOf;
  constructor(public wish: WishlistService, public cart: CartService) {}
  inCart(id: number) { return this.cart.items.some(l => l.part.id === id); }
}
