import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../../services/admin-api.service';

@Component({
  selector: 'app-admin-payments',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './admin-payments.page.html',
  styleUrl: './admin-payments.page.css',
})
export class AdminPaymentsPage implements OnInit {
  summary: any = null;
  items: any[] = [];
  total = 0;
  page = 1;
  pageSize = 10;
  totalPages = 1;
  method = '';
  status = '';
  search = '';
  loading = false;
  notice = '';
  error = '';

  codModalPayment: any = null;
  codForm: any = { amountCollected: 0, collectedBy: '', collectionDate: '', referenceNo: '', notes: '' };
  saving = false;
  modalError = '';
  txDetail: any = null;

  constructor(private api: AdminApiService) {}

  ngOnInit() { this.loadSummary(); this.load(); }
  loadSummary() { this.api.getPaymentsSummary().subscribe({ next: (s) => (this.summary = s) }); }

  load() {
    this.loading = true; this.error = '';
    this.api.getPayments({ method: this.method, status: this.status, search: this.search, page: this.page, pageSize: this.pageSize }).subscribe({
      next: (res) => { this.loading = false; this.items = res.items || []; this.total = res.total || 0; this.totalPages = res.totalPages || 1; },
      error: (err) => { this.loading = false; this.error = err.error?.message || 'Failed to load payments.'; },
    });
  }

  openCodModal(p: any) {
    this.codModalPayment = p;
    this.modalError = '';
    this.codForm = {
      amountCollected: Number((p.amountDue - p.amountPaid).toFixed(2)),
      collectedBy: 'Courier Delivery Team',
      collectionDate: new Date().toISOString().slice(0, 10),
      referenceNo: '',
      notes: '',
    };
  }

  submitCod() {
    if (!this.codModalPayment) return;
    this.saving = true; this.modalError = '';
    this.api.recordCodCollection(this.codModalPayment.paymentId, this.codForm).subscribe({
      next: (res) => { this.saving = false; this.codModalPayment = null; this.notice = res.message || 'COD collection recorded.'; this.loadSummary(); this.load(); },
      error: (err) => { this.saving = false; this.modalError = err.error?.message || 'Failed to record collection.'; },
    });
  }

  viewTransactions(p: any) {
    this.api.getPayment(p.paymentId).subscribe({
      next: (res) => (this.txDetail = res),
      error: (err) => (this.error = err.error?.message || 'Could not load transaction history.'),
    });
  }

  tone(s: string) {
    if (s === 'Paid') return 'abadge ok';
    if (s === 'Pending') return 'abadge warn';
    if (['Failed', 'Refunded', 'Partially Refunded'].includes(s)) return 'abadge bad';
    return 'abadge mute';
  }

  money(v: any) { return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  dateStr(d: string) { return d ? new Date(d).toLocaleDateString() : '—'; }
  dateTimeStr(d: string) { return d ? new Date(d).toLocaleString() : '—'; }
}
