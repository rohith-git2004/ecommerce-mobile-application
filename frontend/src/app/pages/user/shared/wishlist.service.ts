import { Injectable } from '@angular/core';

const KEY = 'ec_wishlist';

// Saved on this phone / browser
@Injectable({ providedIn: 'root' })
export class WishlistService {
  items: any[] = this.read();

  has(id: number) { return this.items.some(p => p.id === id); }
  toggle(p: any) { if (this.has(p.id)) this.remove(p.id); else this.save([...this.items, p]); }
  remove(id: number) { this.save(this.items.filter(p => p.id !== id)); }

  private save(items: any[]) {
    this.items = items;
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch {}
  }
  private read(): any[] {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
  }
}
