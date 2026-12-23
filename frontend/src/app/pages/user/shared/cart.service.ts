import { Injectable } from '@angular/core';

export const stockOf = (p: any) => Math.max(0, Math.floor(p.mainQty) + Math.floor(p.dxbQty));

// One cart shared by all shopping pages
@Injectable({ providedIn: 'root' })
export class CartService {
  items: { part: any; qty: number }[] = [];

  add(part: any, qty = 1) {
    if (!part.price || !stockOf(part)) return;
    const line = this.items.find(l => l.part.id === part.id);
    if (line) line.qty = Math.min(stockOf(part), line.qty + qty);
    else this.items.push({ part, qty: Math.min(stockOf(part), qty) });
  }
  clear() { this.items.splice(0); }
}
