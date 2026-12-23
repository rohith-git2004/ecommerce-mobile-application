import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AdminApiService } from '../../../services/admin-api.service';

@Component({
  selector: 'app-admin-customer-detail',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './admin-customer-detail.page.html',
  styleUrl: './admin-customer-detail.page.css',
})
export class AdminCustomerDetailPage implements OnInit {
  customerId = 0;
  customer: any = null;
  orders: any[] = [];
  payments: any[] = [];
  error = '';

  constructor(private route: ActivatedRoute, private api: AdminApiService) {}

  ngOnInit() {
    this.route.paramMap.subscribe((p) => {
      this.customerId = +(p.get('id') || 0);
      if (this.customerId) this.load();
    });
  }

  load() {
    forkJoin({
      customer: this.api.getCustomer(this.customerId),
      orders: this.api.getCustomerOrders(this.customerId),
      payments: this.api.getCustomerPayments(this.customerId),
    }).subscribe({
      next: (res) => { this.customer = res.customer; this.orders = res.orders || []; this.payments = res.payments || []; },
      error: (err) => { this.error = err.error?.message || 'Failed to load customer details.'; },
    });
  }

  money(v: any) { return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  dateStr(d: string) { return d ? new Date(d).toLocaleDateString() : '—'; }
}
