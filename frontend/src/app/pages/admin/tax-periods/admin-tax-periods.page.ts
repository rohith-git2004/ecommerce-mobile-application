import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../../services/admin-api.service';
import { AlertModalService } from '../../../services/alert-modal.service';

@Component({
  selector: 'app-admin-tax-periods',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-tax-periods.page.html',
  styleUrl: './admin-tax-periods.page.css',
})
export class AdminTaxPeriodsPage implements OnInit {
  items: any[] = [];
  search = '';
  loading = false;
  notice = '';
  error = '';

  modalOpen = false;
  editingId: number | null = null;
  saving = false;
  modalError = '';

  form: any = {
    periodName: '',
    taxPercentage: 5,
    startDate: '',
    endDate: '',
    isDefault: false,
    isActive: true,
  };

  constructor(private api: AdminApiService, private modal: AlertModalService) {}

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.getTaxPeriods().subscribe({
      next: (res) => { this.loading = false; this.items = res || []; },
      error: (err) => { this.loading = false; this.error = err.error?.message || 'Failed to load tax periods.'; },
    });
  }

  get filtered(): any[] {
    const q = this.search.trim().toLowerCase();
    if (!q) return this.items;
    return this.items.filter((x) =>
      String(x.periodName || '').toLowerCase().includes(q) ||
      String(x.taxPercentage ?? '').includes(q),
    );
  }

  openAdd() {
    this.editingId = null;
    this.modalError = '';
    this.form = { periodName: '', taxPercentage: 5, startDate: '', endDate: '', isDefault: false, isActive: true };
    this.modalOpen = true;
  }

  openEdit(row: any) {
    this.editingId = row.taxPeriodId;
    this.modalError = '';
    this.form = {
      periodName: row.periodName || '',
      taxPercentage: row.taxPercentage ?? 0,
      startDate: row.startDate || '',
      endDate: row.endDate || '',
      isDefault: !!row.isDefault,
      isActive: row.isActive !== false,
    };
    this.modalOpen = true;
  }

  closeModal() {
    this.modalOpen = false;
  }

  save() {
    this.saving = true;
    this.modalError = '';
    const req$ = this.editingId
      ? this.api.updateTaxPeriod(this.editingId, this.form)
      : this.api.createTaxPeriod(this.form);

    req$.subscribe({
      next: (res) => {
        this.saving = false;
        this.modalOpen = false;
        const msg = res.message || 'Tax period saved.';
        this.notice = msg;
        this.modal.show(msg, { type: 'success', autoCloseMs: 1800 });
        this.load();
      },
      error: (err) => {
        this.saving = false;
        this.modalError = err.error?.message || 'Could not save tax period.';
      },
    });
  }

  async remove(row: any) {
    const ok = await this.modal.confirm(`Delete tax period "${row.periodName}" (${row.taxPercentage}%)?`, {
      title: 'Delete Tax Period',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    this.api.deleteTaxPeriod(row.taxPeriodId).subscribe({
      next: (res) => {
        const msg = res.message || 'Tax period deleted.';
        this.notice = msg;
        this.modal.show(msg, { type: 'success', autoCloseMs: 1800 });
        this.load();
      },
      error: (err) => { this.error = err.error?.message || 'Could not delete tax period.'; },
    });
  }
}
