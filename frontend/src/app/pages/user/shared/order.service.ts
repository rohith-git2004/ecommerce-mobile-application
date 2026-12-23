import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { apiUrl } from '../../../core/config';

export const STEPS = ['CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED'];
export const LABEL: Record<string, string> = {
  PENDING: 'Payment pending', CONFIRMED: 'Order confirmed', PACKED: 'Packed',
  SHIPPED: 'Shipped', DELIVERED: 'Delivered', EXPIRED: 'Payment expired',
};

@Injectable({ providedIn: 'root' })
export class OrderService {
  constructor(private http: HttpClient) {}
  private url(end: string) { return apiUrl('/api/shop/' + end); }
  quote(lines: any[]) { return this.http.post<any>(this.url('quote'), { lines }); }
  create(lines: any[], deliveryAddress?: any) {
    return this.http.post<any>(this.url('orders'), { lines, deliveryAddress });
  }
  testPay(id: number) { return this.http.post<any>(this.url(`orders/${id}/test-pay`), {}); }
  list() { return this.http.get<any[]>(this.url('orders')); }
  one(id: number) { return this.http.get<any>(this.url('orders/' + id)); }
}
