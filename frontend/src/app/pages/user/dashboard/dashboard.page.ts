import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Router, RouterModule } from '@angular/router';
import { WishlistService } from '../shared/wishlist.service';
import { CartService } from '../shared/cart.service';
import { ApiCache } from '../../../services/api-cache';
import { apiUrl } from '../../../core/config';

export interface Part {
  id: number; name: string; manufCode: string | null; manufName: string | null;
  brandCode: string | null; brandName: string | null; productCode: string | null; mainCode: string;
  price: number; mainQty: number; dxbQty: number; total: number; imageUrl?: string | null;
}
type Mode = 'all' | 'code' | 'brand' | 'manufacturer' | 'module';
interface Option { id: number; name: string; }

@Component({
  selector: 'app-shop-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.css'],
})
export class ShopPage implements OnInit, OnDestroy {
  modes: { key: Mode; label: string }[] = [
    { key: 'all', label: 'All products' }, { key: 'code', label: 'Product code' }, { key: 'brand', label: 'Brand' },
    { key: 'manufacturer', label: 'Manufacturer' }, { key: 'module', label: 'Module' },
  ];
  features = ['🛒 Easy Online Ordering', '🚚 Fast Delivery', '🛡️ Secure Payments', '🎧 Expert Support'];
  mode: Mode = 'all';
  lists: Record<string, Option[]> = { brand: [], manufacturer: [], module: [] };
  picked?: Option;
  pickText = '';
  search = '';
  inStockOnly = false;
  parts: Part[] = [];
  loading = true;
  error = '';
  qty: Record<number, number> = {};
  cart: { part: Part; qty: number }[];
  cartOpen = false;
  private request?: Subscription;
  private wait?: ReturnType<typeof setTimeout>;

  constructor(private api: ApiCache, private router: Router, private basket: CartService, public wish: WishlistService) { this.cart = basket.items; }

  ngOnInit() {
    this.load();
    for (const k of Object.keys(this.lists))
      this.api.load<Option[]>(`/api/shop/${k}s`).subscribe({ next: r => (this.lists[k] = r), error: () => {} });
  }
  ngOnDestroy() { clearTimeout(this.wait); this.request?.unsubscribe(); }

  get picking() { return this.mode === 'brand' || this.mode === 'manufacturer' || this.mode === 'module'; }
  get options() {
    const q = this.pickText.trim().toLowerCase();
    return (this.lists[this.mode] || []).filter(o => o.name.toLowerCase().includes(q));
  }
  get total() { return this.parts[0]?.total ?? 0; }
  imgSrc(path?: string | null) { return !path ? '' : path.startsWith('http') ? path : apiUrl(path); }

  setMode(m: Mode) { this.mode = m; this.picked = undefined; this.pickText = ''; this.clearSearch(); }
  pick(o?: Option) { this.picked = o; this.pickText = ''; this.clearSearch(); }
  clearSearch() { clearTimeout(this.wait); this.search = ''; this.load(); }

  // Waits until typing stops
  onSearch() {
    clearTimeout(this.wait);
    this.wait = setTimeout(() => this.load(), 350);
  }

  toggleStock() { this.inStockOnly = !this.inStockOnly; this.load(); }

  load(more = false) {
    this.request?.unsubscribe();
    const keep = more ? this.parts : [];
    if (!more) this.parts = [];
    this.loading = true;
    this.error = '';
    let url = `/api/shop/products?offset=${keep.length}&${this.mode === 'code' ? 'code' : 'q'}=${encodeURIComponent(this.search.trim())}`;
    if (this.picked) url += `&${this.mode}=${this.picked.id}`;
    if (this.inStockOnly) url += '&stock=in';
    this.request = this.api.load<Part[]>(url).subscribe({
      next: rows => { this.parts = [...keep, ...rows]; this.loading = false; },
      error: () => { this.loading = false; this.error = 'Could not load products. Check that the backend is running.'; },
    });
  }

  stock(p: Part) { return Math.max(0, Math.floor(p.mainQty) + Math.floor(p.dxbQty)); }
  getQty(p: Part) { return this.qty[p.id] ?? 1; }
  step(p: Part, d: number) { this.qty[p.id] = Math.min(this.stock(p), Math.max(1, this.getQty(p) + d)); }

  add(p: Part) { this.basket.add(p, this.getQty(p)); }
  change(i: number, d: number) {
    const l = this.cart[i];
    l.qty = Math.min(this.stock(l.part), Math.max(1, l.qty + d));
  }
  remove(i: number) { this.cart.splice(i, 1); }

  get count() { return this.cart.length; }
  get subtotal() { return this.cart.reduce((s, l) => s + l.part.price * l.qty, 0); }
  get vat() { return Math.round(this.subtotal * 5) / 100; }

  checkout() { this.cartOpen = false; this.router.navigate(['/shop/payment']); }
}
