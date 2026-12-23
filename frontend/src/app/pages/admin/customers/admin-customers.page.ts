import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../../services/admin-api.service';

@Component({
  selector: 'app-admin-customers',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './admin-customers.page.html',
  styleUrl: './admin-customers.page.css',
})
export class AdminCustomersPage implements OnInit {
  items: any[] = [];
  total = 0;
  page = 1;
  pageSize = 10;
  totalPages = 1;
  search = '';
  status = '';
  loading = false;
  notice = '';
  error = '';

  addOpen = false;
  saving = false;
  modalError = '';
  form: any = { fullName: '', email: '', phone: '', legacyCustomerName: '' };

  constructor(private api: AdminApiService) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading = true; this.error = '';
    this.api.getCustomers({ search: this.search, status: this.status, page: this.page, pageSize: this.pageSize }).subscribe({
      next: (res) => { this.loading = false; this.items = res.items || []; this.total = res.total || 0; this.totalPages = res.totalPages || 1; },
      error: (err) => { this.loading = false; this.error = err.error?.message || 'Failed to load customers.'; },
    });
  }

  saveCustomer() {
    this.saving = true; this.modalError = '';
    this.api.createCustomer(this.form).subscribe({
      next: (res) => {
        this.saving = false; this.addOpen = false;
        this.form = { fullName: '', email: '', phone: '', legacyCustomerName: '' };
        this.notice = res.message || 'Customer added.'; this.load();
      },
      error: (err) => { this.saving = false; this.modalError = err.error?.message || 'Could not add customer.'; },
    });
  }

  money(v: any) { return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  dateStr(d: string) { return d ? new Date(d).toLocaleDateString() : '—'; }
}
