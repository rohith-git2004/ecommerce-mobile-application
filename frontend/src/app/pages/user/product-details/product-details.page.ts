import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { apiUrl } from '../../../core/config';
import { CartService, stockOf } from '../shared/cart.service';
import { WishlistService } from '../shared/wishlist.service';

@Component({
  selector: 'app-product-details-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './product-details.page.html',
  styleUrls: ['../shared/common.css', './product-details.page.css'],
})
export class ProductDetailsPage implements OnInit {
  stock = stockOf;
  product?: any;
  item?: any; // the product with the chosen part line
  error = '';

  constructor(private http: HttpClient, private route: ActivatedRoute, public cart: CartService, public wish: WishlistService) {}

  ngOnInit() {
    const id = +(this.route.snapshot.paramMap.get('id') || 0);
    const code = this.route.snapshot.queryParamMap.get('code');
    this.http.get<any>(apiUrl('/api/shop/products/' + id)).subscribe({
      next: (p: any) => {
        this.product = p;
        const part = p.parts.find((x: any) => x.productCode === code) || p.parts[0] || { price: 0 };
        this.item = { id: p.id, name: p.name, mainCode: p.mainCode, mainQty: p.mainQty, dxbQty: p.dxbQty, ...part };
      },
      error: () => (this.error = 'Could not load this product.'),
    });
  }

  inCart() { return this.cart.items.some(l => l.part.id === this.item.id); }
  imgSrc(path?: string | null) { return !path ? '' : path.startsWith('http') ? path : apiUrl(path); }
  selectImage(img: string) { if (this.product) this.product.imageUrl = img; }
}
