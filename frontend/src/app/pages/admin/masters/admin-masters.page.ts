import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AdminApiService } from '../../../services/admin-api.service';
import { AlertModalService } from '../../../services/alert-modal.service';

type MasterTab = 'brands' | 'manufacturers' | 'categories' | 'currencies';

@Component({
  selector: 'app-admin-masters',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-masters.page.html',
  styleUrl: './admin-masters.page.css',
})
export class AdminMastersPage implements OnInit {
  tab: MasterTab = 'brands';
  brands: any[] = [];
  manufacturers: any[] = [];
  categories: any[] = [];
  currencies: any[] = [];

  search = '';
  loading = false;
  notice = '';
  error = '';

  modalOpen = false;
  editingId: number | null = null;
  saving = false;
  modalError = '';

  form: any = {
    name: '',
    code: '',
    country: '',
    slug: '',
    symbol: '',
    exchangeRate: 1,
    isDefault: false,
    description: '',
    isActive: true,
  };

  constructor(private api: AdminApiService, private modal: AlertModalService, private route: ActivatedRoute) {}

  ngOnInit() {
    this.route.queryParams.subscribe((q) => {
      const t = q['tab'];
      if (t === 'brands' || t === 'manufacturers' || t === 'categories' || t === 'currencies') {
        this.setTab(t);
      }
    });
    this.loadAll();
  }

  setTab(t: MasterTab) {
    this.tab = t;
    this.search = '';
    this.notice = '';
    this.error = '';
  }

  loadAll() {
    this.loading = true;
    this.api.getBrands().subscribe({ next: (r) => { this.brands = r || []; this.loading = false; }, error: () => (this.loading = false) });
    this.api.getManufacturers().subscribe({ next: (r) => (this.manufacturers = r || []) });
    this.api.getMasterCategories().subscribe({ next: (r) => (this.categories = r || []) });
    this.api.getCurrencies().subscribe({ next: (r) => (this.currencies = r || []) });
  }

  get activeRows(): any[] {
    const q = this.search.trim().toLowerCase();
    const src = this.tab === 'brands'
      ? this.brands
      : this.tab === 'manufacturers'
        ? this.manufacturers
        : this.tab === 'categories'
          ? this.categories
          : this.currencies;
    if (!q) return src;
    return src.filter((r) =>
      [r.name, r.code, r.slug, r.country, r.symbol, r.description]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }

  get tabTitle(): string {
    return this.tab === 'brands' ? 'Brand'
      : this.tab === 'manufacturers' ? 'Manufacturer'
      : this.tab === 'categories' ? 'Category'
      : 'Currency';
  }

  openAdd() {
    this.editingId = null;
    this.modalError = '';
    this.form = {
      name: '', code: '', country: '', slug: '', symbol: '',
      exchangeRate: 1, isDefault: false, description: '', isActive: true,
    };
    this.modalOpen = true;
  }

  openEdit(row: any) {
    this.editingId = row.brandId ?? row.manufacturerId ?? row.categoryId ?? row.currencyId;
    this.modalError = '';
    this.form = {
      name: row.name || '',
      code: row.code || '',
      country: row.country || '',
      slug: row.slug || '',
      symbol: row.symbol || '',
      exchangeRate: row.exchangeRate ?? 1,
      isDefault: !!row.isDefault,
      description: row.description || '',
      isActive: row.isActive !== false,
    };
    this.modalOpen = true;
  }

  closeModal() { this.modalOpen = false; }

  save() {
    this.saving = true;
    this.modalError = '';
    const id = this.editingId;
    let req$;
    if (this.tab === 'brands') {
      req$ = id ? this.api.updateBrand(id, this.form) : this.api.createBrand(this.form);
    } else if (this.tab === 'manufacturers') {
      req$ = id ? this.api.updateManufacturer(id, this.form) : this.api.createManufacturer(this.form);
    } else if (this.tab === 'categories') {
      req$ = id ? this.api.updateMasterCategory(id, this.form) : this.api.createMasterCategory(this.form);
    } else {
      req$ = id ? this.api.updateCurrency(id, this.form) : this.api.createCurrency(this.form);
    }

    req$.subscribe({
      next: (res) => {
        this.saving = false;
        this.modalOpen = false;
        const msg = res.message || `${this.tabTitle} saved.`;
        this.notice = msg;
        this.modal.show(msg, { type: 'success', autoCloseMs: 1800 });
        this.loadAll();
      },
      error: (err) => {
        this.saving = false;
        this.modalError = err.error?.message || `Could not save ${this.tabTitle.toLowerCase()}.`;
      },
    });
  }

  async remove(row: any) {
    const id = row.brandId ?? row.manufacturerId ?? row.categoryId ?? row.currencyId;
    const ok = await this.modal.confirm(`Delete ${this.tabTitle.toLowerCase()} "${row.name || row.code}"?`, {
      title: `Delete ${this.tabTitle}`,
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    let req$;
    if (this.tab === 'brands') req$ = this.api.deleteBrand(id);
    else if (this.tab === 'manufacturers') req$ = this.api.deleteManufacturer(id);
    else if (this.tab === 'categories') req$ = this.api.deleteMasterCategory(id);
    else req$ = this.api.deleteCurrency(id);

    req$.subscribe({
      next: (res) => {
        const msg = res.message || `${this.tabTitle} deleted.`;
        this.notice = msg;
        this.modal.show(msg, { type: 'success', autoCloseMs: 1800 });
        this.loadAll();
      },
      error: (err) => { this.error = err.error?.message || `Could not delete ${this.tabTitle.toLowerCase()}.`; },
    });
  }
}
