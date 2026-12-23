import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AdminApiService } from '../../../services/admin-api.service';

@Component({
  selector: 'app-admin-order-detail',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './admin-order-detail.page.html',
  styleUrl: './admin-order-detail.page.css',
})
export class AdminOrderDetailPage implements OnInit {
  orderId = 0;
  order: any = null;
  nextStatus = '';
  statusNotes = '';
  updating = false;
  notice = '';
  error = '';

  constructor(private route: ActivatedRoute, private api: AdminApiService) {}

  ngOnInit() {
    this.route.paramMap.subscribe((p) => {
      this.orderId = +(p.get('id') || 0);
      if (this.orderId) this.load();
    });
  }

  load() {
    this.error = '';
    this.api.getOrder(this.orderId).subscribe({
      next: (res) => { this.order = res; this.nextStatus = res.allowedNextStatuses?.[0] || ''; },
      error: (err) => { this.error = err.error?.message || 'Failed to load order details.'; },
    });
  }

  updateStatus() {
    if (!this.nextStatus) return;
    this.updating = true; this.notice = ''; this.error = '';
    this.api.updateOrderStatus(this.orderId, this.nextStatus, this.statusNotes).subscribe({
      next: (res) => { this.updating = false; this.statusNotes = ''; this.notice = res.message || 'Status updated.'; this.load(); },
      error: (err) => { this.updating = false; this.error = err.error?.message || 'Status update failed.'; },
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
