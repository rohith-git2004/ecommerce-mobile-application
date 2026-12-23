import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../../services/admin-api.service';

@Component({
  selector: 'app-admin-orders',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './admin-orders.page.html',
  styleUrl: './admin-orders.page.css',
})
export class AdminOrdersPage implements OnInit {
  items: any[] = [];
  total = 0;
  page = 1;
  pageSize = 10;
  totalPages = 1;
  search = '';
  orderStatus = '';
  paymentMethod = '';
  paymentStatus = '';
  loading = false;
  notice = '';
  error = '';

  createOpen = false;
  saving = false;
  modalError = '';
  customers: any[] = [];
  products: any[] = [];
  newOrder: any = { customerId: '', paymentMethod: 'COD', discountAmount: 0, taxRate: 5, deliveryCharges: 25, notes: '', items: [] };

  constructor(private api: AdminApiService) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading = true;
    this.error = '';
    this.api.getOrders({
      search: this.search, orderStatus: this.orderStatus, paymentMethod: this.paymentMethod,
      paymentStatus: this.paymentStatus, page: this.page, pageSize: this.pageSize,
    }).subscribe({
      next: (res) => { this.loading = false; this.items = res.items || []; this.total = res.total || 0; this.totalPages = res.totalPages || 1; },
      error: (err) => { this.loading = false; this.error = err.error?.message || 'Failed to load orders.'; },
    });
  }

  openCreate() {
    this.modalError = '';
    this.createOpen = true;
    this.api.getCustomers({ pageSize: 50 }).subscribe({
      next: (r) => { this.customers = r.items || []; if (this.customers.length && !this.newOrder.customerId) this.newOrder.customerId = this.customers[0].customerId; },
    });
    this.api.getProducts({ pageSize: 50, status: 'Active' }).subscribe({
      next: (r) => { this.products = r.items || []; this.newOrder.items = [{ productId: this.products[0]?.productId || '', quantity: 1 }]; },
    });
  }

  addLine() { this.newOrder.items.push({ productId: this.products[0]?.productId || '', quantity: 1 }); }
  removeLine(i: number) { if (this.newOrder.items.length > 1) this.newOrder.items.splice(i, 1); }

  submitCreate() {
    this.saving = true; this.modalError = '';
    this.api.createOrder(this.newOrder).subscribe({
      next: (res) => { this.saving = false; this.createOpen = false; this.notice = `Order ${res.orderNumber} created (Grand Total: ${this.money(res.grandTotal)}).`; this.load(); },
      error: (err) => { this.saving = false; this.modalError = err.error?.message || 'Could not create order.'; },
    });
  }

  tone(s: string) {
    if (['Completed', 'Paid'].includes(s)) return 'abadge ok';
    if (['Pending', 'Confirmed', 'Processing', 'Shipped'].includes(s)) return 'abadge warn';
    if (['Cancelled', 'Failed', 'Refunded'].includes(s)) return 'abadge bad';
    return 'abadge mute';
  }

  money(v: any) { return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  dateStr(d: string) { return d ? new Date(d).toLocaleString() : '—'; }
}
