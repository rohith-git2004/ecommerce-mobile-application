import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { AdminApiService } from '../../../services/admin-api.service';
import { Dashboard, DashboardService } from '../../../services/dashboard.service';
import { Chart, buildConfig } from '../../../shared/chart';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './admin-dashboard.page.html',
  styleUrl: './admin-dashboard.page.css',
})
export class AdminDashboardPage implements OnInit, OnDestroy {
  @ViewChild('salesChart') salesCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('ordersChart') ordersCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('payChart') payCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('erpMonthlyChart') erpMonthlyCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('erpTopChart') erpTopCanvas?: ElementRef<HTMLCanvasElement>;

  range = 'all';
  fromDate = '';
  toDate = '';
  loading = false;
  error = '';

  stats: any = null;
  legacySummary: any = null;
  recentOrders: any[] = [];
  recentTransactions: any[] = [];
  topProducts: any[] = [];
  latestCustomers: any[] = [];

  // ERP Overview state
  erpKpis: { label: string; key: 'sales' | 'purchase' | 'profit' | 'recv' | 'pay' }[] = [
    { label: 'Sales', key: 'sales' },
    { label: 'Purchases', key: 'purchase' },
    { label: 'Profit', key: 'profit' },
    { label: 'Receivable', key: 'recv' },
    { label: 'Payable', key: 'pay' },
  ];
  erpData: Dashboard | null = null;
  erpBusy = false;
  erpError = '';

  private portalCharts: Chart[] = [];
  private erpCharts: (Chart | undefined)[] = [];
  private erpSub?: Subscription;

  constructor(private api: AdminApiService, private erpDash: DashboardService) {}

  ngOnInit() {
    this.loadAll();
    this.loadErp(false);
  }

  onRangeChange() {
    if (this.range !== 'custom') this.loadAll();
  }

  loadAll() {
    this.loading = true;
    this.error = '';
    const filters = { range: this.range, from: this.fromDate, to: this.toDate };

    forkJoin({
      dash: this.api.getDashboard(filters),
      sales: this.api.getMonthlySales(filters),
      orders: this.api.getMonthlyOrders(filters),
      recent: this.api.getRecentOrders(filters),
      top: this.api.getTopProducts(filters),
    }).subscribe({
      next: (res) => {
        this.loading = false;
        this.stats = res.dash.stats;
        this.legacySummary = res.dash.legacyErpSummary;
        this.recentTransactions = res.dash.recentTransactions || [];
        this.latestCustomers = res.dash.latestCustomers || [];
        this.recentOrders = res.recent || [];
        this.topProducts = res.top?.portalTopProducts || [];
        setTimeout(() => this.renderPortalCharts(res.sales?.portalMonthly || [], res.orders || [], res.dash.paymentBreakdown || []), 0);
      },
      error: (err) => {
        this.loading = false;
        this.error = err.error?.message || 'Could not load dashboard metrics.';
      },
    });
  }

  refreshErp() {
    this.loadErp(true);
  }

  private loadErp(fresh: boolean) {
    this.erpSub?.unsubscribe();
    this.erpBusy = true;
    this.erpError = '';
    const src$ = fresh ? this.erpDash.refresh() : this.erpDash.load();
    this.erpSub = src$.subscribe({
      next: (d) => {
        this.erpData = d;
        setTimeout(() => this.renderErpCharts(d), 0);
      },
      error: (e) => {
        this.erpBusy = false;
        this.erpError = e.error?.message || 'Could not load ERP overview.';
      },
      complete: () => (this.erpBusy = false),
    });
  }

  private renderPortalCharts(sales: any[], orders: any[], breakdown: any[]) {
    this.portalCharts.forEach((c) => c.destroy());
    this.portalCharts = [];

    if (this.salesCanvas) {
      this.portalCharts.push(
        new Chart(this.salesCanvas.nativeElement, {
          type: 'bar',
          data: {
            labels: sales.map((s) => s.month),
            datasets: [{ label: 'Revenue', data: sales.map((s) => s.revenue), backgroundColor: '#2563eb', borderRadius: 6 }],
          },
          options: { responsive: true, maintainAspectRatio: false },
        }),
      );
    }

    if (this.ordersCanvas) {
      this.portalCharts.push(
        new Chart(this.ordersCanvas.nativeElement, {
          type: 'line',
          data: {
            labels: orders.map((o) => o.month),
            datasets: [
              { label: 'Total Orders', data: orders.map((o) => o.totalOrders), borderColor: '#2563eb', tension: 0.3 },
              { label: 'Completed', data: orders.map((o) => o.completedOrders), borderColor: '#16a34a', tension: 0.3 },
            ],
          },
          options: { responsive: true, maintainAspectRatio: false },
        }),
      );
    }

    if (this.payCanvas) {
      this.portalCharts.push(
        new Chart(this.payCanvas.nativeElement, {
          type: 'doughnut',
          data: {
            labels: breakdown.map((b) => b.method),
            datasets: [{ data: breakdown.map((b) => b.totalAmount), backgroundColor: ['#f59e0b', '#0284c7'] }],
          },
          options: { responsive: true, maintainAspectRatio: false },
        }),
      );
    }
  }

  private renderErpCharts(d: Dashboard) {
    this.erpCharts.forEach((c) => c?.destroy());
    this.erpCharts = [];

    if (this.erpMonthlyCanvas && d.monthly?.labels?.length) {
      this.erpCharts.push(
        new Chart(this.erpMonthlyCanvas.nativeElement, buildConfig('bar', d.monthly.labels, d.monthly.series, ['Sales', 'Purchases'])),
      );
    }
    if (this.erpTopCanvas && d.top?.labels?.length) {
      this.erpCharts.push(
        new Chart(this.erpTopCanvas.nativeElement, buildConfig('hbar', d.top.labels, d.top.series, ['Sales'])),
      );
    }
  }

  money(v: any): string { return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  intFmt(v?: number): string { return v == null ? '—' : Math.round(v).toLocaleString('en-IN'); }

  statusTone(status: string): string {
    if (['Completed', 'Paid'].includes(status)) return 'abadge ok';
    if (['Pending', 'Processing', 'Confirmed', 'Shipped'].includes(status)) return 'abadge warn';
    if (['Cancelled', 'Failed', 'Refunded'].includes(status)) return 'abadge bad';
    return 'abadge mute';
  }

  ngOnDestroy() {
    this.erpSub?.unsubscribe();
    this.portalCharts.forEach((c) => c.destroy());
    this.erpCharts.forEach((c) => c?.destroy());
  }
}
