import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../../services/admin-api.service';

@Component({
  selector: 'app-admin-reports',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-reports.page.html',
  styleUrl: './admin-reports.page.css',
})
export class AdminReportsPage implements OnInit {
  tab: 'sales' | 'orders' | 'payments' | 'products' = 'sales';
  period = 'monthly';
  range = 'all';
  fromDate = '';
  toDate = '';
  error = '';

  salesData: any = null;
  ordersData: any = null;
  paymentsData: any = null;
  productsData: any = null;

  constructor(private api: AdminApiService) {}

  ngOnInit() { this.load(); }

  load() {
    this.error = '';
    const q = { period: this.period, range: this.range, from: this.fromDate, to: this.toDate };
    if (this.tab === 'sales') this.api.getSalesReport(q).subscribe({ next: (r) => (this.salesData = r), error: (e) => (this.error = e.error?.message || 'Report failed.') });
    else if (this.tab === 'orders') this.api.getOrdersReport(q).subscribe({ next: (r) => (this.ordersData = r), error: (e) => (this.error = e.error?.message || 'Report failed.') });
    else if (this.tab === 'payments') this.api.getPaymentsReport(q).subscribe({ next: (r) => (this.paymentsData = r), error: (e) => (this.error = e.error?.message || 'Report failed.') });
    else if (this.tab === 'products') this.api.getProductsReport(q).subscribe({ next: (r) => (this.productsData = r), error: (e) => (this.error = e.error?.message || 'Report failed.') });
  }

  exportCsv() {
    let rows: string[][] = [];
    if (this.tab === 'sales' && this.salesData) {
      rows = [['Source', 'Period', 'Count', 'Sales', 'Profit']];
      (this.salesData.adminPortal?.series || []).forEach((r: any) => rows.push(['Admin Portal', r.periodLabel, String(r.ordersCount), String(r.totalSales), '']));
      (this.salesData.legacyErp?.series || []).forEach((r: any) => rows.push(['Legacy ERP_SALES', r.periodLabel, String(r.voucherCount), String(r.totalSales), String(r.totalProfit)]));
    } else if (this.tab === 'orders' && this.ordersData) {
      rows = [['Customer', 'Email', 'Orders', 'Total Purchases', 'Last Order']];
      (this.ordersData.customerSummaries || []).forEach((c: any) => rows.push([c.customerName, c.email, String(c.totalOrders), String(c.totalPurchases), c.lastOrderDate || '']));
    } else if (this.tab === 'payments' && this.paymentsData) {
      rows = [['Order #', 'Date', 'Customer', 'Method', 'Status', 'Outstanding']];
      (this.paymentsData.outstandingList || []).forEach((o: any) => rows.push([o.orderNumber, o.orderDate, o.customerName, o.paymentMethod, o.paymentStatus, String(o.outstandingAmount)]));
    } else if (this.tab === 'products' && this.productsData) {
      rows = [['Source', 'Product', 'Units Sold', 'Revenue']];
      (this.productsData.portalProducts || []).forEach((p: any) => rows.push(['Admin Portal', p.name, String(p.unitsSold), String(p.revenue)]));
      (this.productsData.legacyProducts || []).forEach((p: any) => rows.push(['Legacy ERP_SALES', p.name, String(p.unitsSold), String(p.revenue)]));
    }
    if (!rows.length) return;
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `eurocloud-admin-${this.tab}-report.csv`;
    a.click();
  }

  printReport() { window.print(); }
  money(v: any) { return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  dateStr(d: string) { return d ? new Date(d).toLocaleDateString() : '—'; }
}
