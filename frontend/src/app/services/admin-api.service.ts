import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { apiUrl } from '../core/config';

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  constructor(private http: HttpClient) {}

  private params(obj: Record<string, any> = {}): HttpParams {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
    }
    return p;
  }

  getDashboard(filters: any) { return this.http.get<any>(apiUrl('/api/admin/dashboard'), { params: this.params(filters) }); }
  getMonthlySales(filters: any) { return this.http.get<any>(apiUrl('/api/admin/dashboard/monthly-sales'), { params: this.params(filters) }); }
  getMonthlyOrders(filters: any) { return this.http.get<any[]>(apiUrl('/api/admin/dashboard/monthly-orders'), { params: this.params(filters) }); }
  getRecentOrders(filters: any) { return this.http.get<any[]>(apiUrl('/api/admin/dashboard/recent-orders'), { params: this.params(filters) }); }
  getTopProducts(filters: any) { return this.http.get<any>(apiUrl('/api/admin/dashboard/top-products'), { params: this.params(filters) }); }

  getCategories() { return this.http.get<any[]>(apiUrl('/api/admin/products/categories/list')); }
  getProducts(q: any) { return this.http.get<any>(apiUrl('/api/admin/products'), { params: this.params(q) }); }
  getProduct(id: number) { return this.http.get<any>(apiUrl(`/api/admin/products/${id}`)); }
  createProduct(body: any) { return this.http.post<any>(apiUrl('/api/admin/products'), body); }
  updateProduct(id: number, body: any) { return this.http.put<any>(apiUrl(`/api/admin/products/${id}`), body); }
  deleteProduct(id: number) { return this.http.delete<any>(apiUrl(`/api/admin/products/${id}`)); }
  uploadProductImages(id: number, files: File[], replace = false) {
    const fd = new FormData();
    files.forEach((f) => fd.append('images', f));
    return this.http.post<any>(apiUrl(`/api/admin/products/${id}/images?replace=${replace}`), fd);
  }
  setPrimaryImage(productId: number, imageId: number) {
    return this.http.put<any>(apiUrl(`/api/admin/products/${productId}/images/${imageId}/primary`), {});
  }
  deleteProductImage(productId: number, imageId: number) {
    return this.http.delete<any>(apiUrl(`/api/admin/products/${productId}/images/${imageId}`));
  }

  getOrders(q: any) { return this.http.get<any>(apiUrl('/api/admin/orders'), { params: this.params(q) }); }
  getOrder(id: number) { return this.http.get<any>(apiUrl(`/api/admin/orders/${id}`)); }
  createOrder(body: any) { return this.http.post<any>(apiUrl('/api/admin/orders'), body); }
  updateOrderStatus(id: number, status: string, notes: string) {
    return this.http.put<any>(apiUrl(`/api/admin/orders/${id}/status`), { status, notes });
  }

  getPaymentsSummary() { return this.http.get<any>(apiUrl('/api/admin/payments/summary')); }
  getPayments(q: any) { return this.http.get<any>(apiUrl('/api/admin/payments'), { params: this.params(q) }); }
  getPayment(id: number) { return this.http.get<any>(apiUrl(`/api/admin/payments/${id}`)); }
  recordCodCollection(id: number, body: any) { return this.http.put<any>(apiUrl(`/api/admin/payments/${id}/collection`), body); }
  verifyOnlinePayment(id: number, body: any) { return this.http.post<any>(apiUrl(`/api/admin/payments/${id}/verify-online`), body); }

  getCustomers(q: any) { return this.http.get<any>(apiUrl('/api/admin/customers'), { params: this.params(q) }); }
  createCustomer(body: any) { return this.http.post<any>(apiUrl('/api/admin/customers'), body); }
  getCustomer(id: number) { return this.http.get<any>(apiUrl(`/api/admin/customers/${id}`)); }
  getCustomerOrders(id: number) { return this.http.get<any[]>(apiUrl(`/api/admin/customers/${id}/orders`)); }
  getCustomerPayments(id: number) { return this.http.get<any[]>(apiUrl(`/api/admin/customers/${id}/payments`)); }

  getSalesReport(q: any) { return this.http.get<any>(apiUrl('/api/admin/reports/sales'), { params: this.params(q) }); }
  getOrdersReport(q: any) { return this.http.get<any>(apiUrl('/api/admin/reports/orders'), { params: this.params(q) }); }
  getPaymentsReport(q: any) { return this.http.get<any>(apiUrl('/api/admin/reports/payments'), { params: this.params(q) }); }
  getProductsReport(q: any) { return this.http.get<any>(apiUrl('/api/admin/reports/products'), { params: this.params(q) }); }

  getSettings() { return this.http.get<any[]>(apiUrl('/api/admin/settings')); }
  saveSettings(settings: any[]) { return this.http.put<any>(apiUrl('/api/admin/settings'), { settings }); }

  getBrands() { return this.http.get<any[]>(apiUrl('/api/admin/masters/brands')); }
  createBrand(body: any) { return this.http.post<any>(apiUrl('/api/admin/masters/brands'), body); }
  updateBrand(id: number, body: any) { return this.http.put<any>(apiUrl(`/api/admin/masters/brands/${id}`), body); }
  deleteBrand(id: number) { return this.http.delete<any>(apiUrl(`/api/admin/masters/brands/${id}`)); }

  getManufacturers() { return this.http.get<any[]>(apiUrl('/api/admin/masters/manufacturers')); }
  createManufacturer(body: any) { return this.http.post<any>(apiUrl('/api/admin/masters/manufacturers'), body); }
  updateManufacturer(id: number, body: any) { return this.http.put<any>(apiUrl(`/api/admin/masters/manufacturers/${id}`), body); }
  deleteManufacturer(id: number) { return this.http.delete<any>(apiUrl(`/api/admin/masters/manufacturers/${id}`)); }

  getMasterCategories() { return this.http.get<any[]>(apiUrl('/api/admin/masters/categories')); }
  createMasterCategory(body: any) { return this.http.post<any>(apiUrl('/api/admin/masters/categories'), body); }
  updateMasterCategory(id: number, body: any) { return this.http.put<any>(apiUrl(`/api/admin/masters/categories/${id}`), body); }
  deleteMasterCategory(id: number) { return this.http.delete<any>(apiUrl(`/api/admin/masters/categories/${id}`)); }

  getCurrencies() { return this.http.get<any[]>(apiUrl('/api/admin/masters/currencies')); }
  createCurrency(body: any) { return this.http.post<any>(apiUrl('/api/admin/masters/currencies'), body); }
  updateCurrency(id: number, body: any) { return this.http.put<any>(apiUrl(`/api/admin/masters/currencies/${id}`), body); }
  deleteCurrency(id: number) { return this.http.delete<any>(apiUrl(`/api/admin/masters/currencies/${id}`)); }

  getTaxPeriods() { return this.http.get<any[]>(apiUrl('/api/admin/masters/tax-periods')); }
  createTaxPeriod(body: any) { return this.http.post<any>(apiUrl('/api/admin/masters/tax-periods'), body); }
  updateTaxPeriod(id: number, body: any) { return this.http.put<any>(apiUrl(`/api/admin/masters/tax-periods/${id}`), body); }
  deleteTaxPeriod(id: number) { return this.http.delete<any>(apiUrl(`/api/admin/masters/tax-periods/${id}`)); }
}
