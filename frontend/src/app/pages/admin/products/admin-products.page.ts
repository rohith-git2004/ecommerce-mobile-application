import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { mediaUrl } from '../../../core/config';
import { AdminApiService } from '../../../services/admin-api.service';
import { AlertModalService } from '../../../services/alert-modal.service';

@Component({
  selector: 'app-admin-products',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './admin-products.page.html',
  styleUrl: './admin-products.page.css',
})
export class AdminProductsPage implements OnInit {
  categories: any[] = [];
  brands: any[] = [];
  manufacturers: any[] = [];
  taxPeriods: any[] = [];
  items: any[] = [];
  total = 0;
  page = 1;
  pageSize = 10;
  totalPages = 1;

  search = '';
  categoryId = '';
  statusFilter = '';
  sortBy = 'createdAt';
  loading = false;
  notice = '';
  error = '';

  modalOpen = false;
  editingId: number | null = null;
  saving = false;
  modalError = '';
  selectedFiles: File[] = [];
  replaceImages = false;
  existingImages: any[] = [];

  form: any = { name: '', sku: '', categoryId: '', brandId: '', manufacturerId: '', taxPeriodId: '', taxPercentage: 5, description: '', sellingPrice: 0, originalPrice: 0, stockQuantity: 0, status: 'Active' };
  mediaUrl = mediaUrl;

  constructor(private api: AdminApiService, private modal: AlertModalService, private route: ActivatedRoute) {}

  ngOnInit() {
    this.api.getCategories().subscribe({ next: (c) => (this.categories = c || []) });
    this.api.getBrands().subscribe({ next: (b) => (this.brands = (b || []).filter((x: any) => x.isActive)) });
    this.api.getManufacturers().subscribe({ next: (m) => (this.manufacturers = (m || []).filter((x: any) => x.isActive)) });
    this.api.getTaxPeriods().subscribe({ next: (t) => (this.taxPeriods = (t || []).filter((x: any) => x.isActive)) });
    this.route.queryParams.subscribe((q) => {
      if (q['create'] === '1') this.openAdd();
    });
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.getProducts({
      search: this.search, categoryId: this.categoryId, status: this.statusFilter,
      sortBy: this.sortBy, sortDir: this.sortBy === 'createdAt' ? 'desc' : 'asc',
      page: this.page, pageSize: this.pageSize,
    }).subscribe({
      next: (res) => { this.loading = false; this.items = res.items || []; this.total = res.total || 0; this.totalPages = res.totalPages || 1; },
      error: (err) => { this.loading = false; this.error = err.error?.message || 'Failed to load products.'; },
    });
  }

  openAdd() {
    this.editingId = null; this.modalError = ''; this.selectedFiles = []; this.existingImages = []; this.replaceImages = false;
    const defTax = this.taxPeriods.find((t) => t.isDefault) || this.taxPeriods[0];
    this.form = {
      name: '', sku: '', categoryId: this.categories[0]?.categoryId || '',
      brandId: this.brands[0]?.brandId || '', manufacturerId: this.manufacturers[0]?.manufacturerId || '',
      taxPeriodId: defTax?.taxPeriodId || '', taxPercentage: defTax?.taxPercentage ?? 5,
      description: '', sellingPrice: 0, originalPrice: 0, stockQuantity: 0, status: 'Active',
    };
    this.modalOpen = true;
  }

  onTaxPeriodChange() {
    const found = this.taxPeriods.find((t) => String(t.taxPeriodId) === String(this.form.taxPeriodId));
    if (found) this.form.taxPercentage = found.taxPercentage;
  }

  openEdit(p: any) {
    this.editingId = p.productId; this.modalError = ''; this.selectedFiles = []; this.replaceImages = false; this.existingImages = []; this.modalOpen = true;
    this.api.getProduct(p.productId).subscribe({
      next: (detail) => {
        this.form = {
          name: detail.name, sku: detail.sku, categoryId: detail.categoryId,
          brandId: detail.brandId || '', manufacturerId: detail.manufacturerId || '',
          taxPeriodId: detail.taxPeriodId || '', taxPercentage: detail.taxPercentage ?? 5,
          description: detail.description || '',
          sellingPrice: detail.sellingPrice, originalPrice: detail.originalPrice, stockQuantity: detail.stockQuantity, status: detail.status,
        };
        this.existingImages = detail.images || [];
      },
      error: (err) => (this.modalError = err.error?.message || 'Could not load product details.'),
    });
  }

  closeModal() { this.modalOpen = false; }
  onFilesSelected(ev: Event) { const inp = ev.target as HTMLInputElement; this.selectedFiles = inp.files ? Array.from(inp.files) : []; }

  saveProduct() {
    this.saving = true; this.modalError = '';
    const req$ = this.editingId ? this.api.updateProduct(this.editingId, this.form) : this.api.createProduct(this.form);
    req$.subscribe({
      next: (res) => {
        const productId = this.editingId || res.productId;
        if (this.selectedFiles.length && productId) {
          this.api.uploadProductImages(productId, this.selectedFiles, this.replaceImages).subscribe({
            next: () => {
              this.saving = false; this.modalOpen = false;
              this.notice = 'Product and images saved.';
              this.modal.show(this.notice, { type: 'success', autoCloseMs: 1800 });
              this.load();
            },
            error: (err) => { this.saving = false; this.modalError = err.error?.message || 'Product saved, image upload failed.'; this.load(); },
          });
        } else {
          this.saving = false; this.modalOpen = false;
          this.notice = res.message || 'Product saved.';
          this.modal.show(this.notice, { type: 'success', autoCloseMs: 1800 });
          this.load();
        }
      },
      error: (err) => { this.saving = false; this.modalError = err.error?.message || 'Could not save product.'; },
    });
  }

  setPrimary(imageId: number) {
    if (!this.editingId) return;
    this.api.setPrimaryImage(this.editingId, imageId).subscribe({
      next: () => { this.existingImages = this.existingImages.map((i) => ({ ...i, isPrimary: i.imageId === imageId })); this.load(); },
    });
  }

  async deleteImage(imageId: number) {
    if (!this.editingId) return;
    const ok = await this.modal.confirm('Delete this product image?', { title: 'Delete Image', confirmText: 'Delete', danger: true });
    if (!ok) return;
    this.api.deleteProductImage(this.editingId, imageId).subscribe({
      next: () => {
        this.existingImages = this.existingImages.filter((i) => i.imageId !== imageId);
        this.modal.show('Image deleted.', { type: 'success', autoCloseMs: 1500 });
        this.load();
      },
    });
  }

  async confirmDelete(p: any) {
    const ok = await this.modal.confirm(`Delete product "${p.name}" (${p.sku})?`, { title: 'Delete Product', confirmText: 'Delete', danger: true });
    if (!ok) return;
    this.notice = ''; this.error = '';
    this.api.deleteProduct(p.productId).subscribe({
      next: (res) => {
        this.notice = res.message || 'Product deleted.';
        this.modal.show(this.notice, { type: 'success', autoCloseMs: 1800 });
        this.load();
      },
      error: (err) => { this.error = err.error?.message || 'Failed to delete product.'; },
    });
  }

  money(v: any) { return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  dateStr(d: string) { return d ? new Date(d).toLocaleDateString() : '—'; }
}
