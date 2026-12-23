import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterOutlet } from '@angular/router';
import { AdminAuthService } from '../../core/admin-auth.service';

interface AdminMenuNode {
  title: string;
  route?: string;
  queryParams?: Record<string, string>;
  action?: 'logout';
  children?: AdminMenuNode[];
}

@Component({
  selector: 'app-admin-header',
  standalone: true,
  imports: [CommonModule, RouterOutlet],
  templateUrl: './admin-header.component.html',
  styleUrl: './admin-header.component.css',
})
export class AdminHeaderComponent implements OnInit {
  menuOpen = false;
  popOpen = false;
  private expanded = new Set<string>(['Catalog & Products']);

  menu: AdminMenuNode[] = [
    { title: 'Dashboard', route: '/admin/dashboard' },
    {
      title: 'Catalog & Products',
      children: [
        { title: 'All Products', route: '/admin/products' },
        { title: 'Create Product', route: '/admin/products', queryParams: { create: '1' } },
        { title: 'Brands', route: '/admin/masters', queryParams: { tab: 'brands' } },
        { title: 'Manufacturers', route: '/admin/masters', queryParams: { tab: 'manufacturers' } },
        { title: 'Categories', route: '/admin/masters', queryParams: { tab: 'categories' } },
        { title: 'Currencies', route: '/admin/masters', queryParams: { tab: 'currencies' } },
        { title: 'Tax Periods', route: '/admin/tax-periods' },
      ],
    },
    {
      title: 'Sales & Operations',
      children: [
        { title: 'Orders', route: '/admin/orders' },
        { title: 'Payments', route: '/admin/payments' },
        { title: 'Customers', route: '/admin/customers' },
      ],
    },
    {
      title: 'Analytics & AI',
      children: [
        { title: 'Reports & Analytics', route: '/admin/reports' },
        { title: 'AI Assistant', route: '/admin/ai-assistant' },
        { title: 'Chart Builder', route: '/admin/chart-builder' },
      ],
    },
    { title: 'Settings', route: '/admin/settings' },
    { title: 'User / ERP App', route: '/login' },
    { title: 'Logout', action: 'logout' },
  ];

  constructor(public auth: AdminAuthService, private router: Router) {}

  ngOnInit() {
    if (!this.auth.admin) {
      this.auth.loadProfile().subscribe({ error: () => {} });
    }
  }

  isOpen(m: AdminMenuNode): boolean {
    return this.expanded.has(m.title);
  }

  toggle(m: AdminMenuNode) {
    if (this.expanded.has(m.title)) this.expanded.delete(m.title);
    else this.expanded.add(m.title);
  }

  isCurrent(m: AdminMenuNode): boolean {
    if (!m.route) return false;
    const url = this.router.url;
    if (m.queryParams) {
      const qs = new URLSearchParams(m.queryParams).toString();
      return url === `${m.route}?${qs}`;
    }
    return url === m.route || (url.startsWith(m.route + '/') && !url.includes('?'));
  }

  go(m: AdminMenuNode) {
    this.menuOpen = false;
    if (m.action === 'logout') {
      this.logout();
      return;
    }
    if (m.route) {
      this.router.navigate([m.route], { queryParams: m.queryParams || {} });
    }
  }

  goSettings() {
    this.popOpen = false;
    this.router.navigateByUrl('/admin/settings');
  }

  logout() {
    this.popOpen = false;
    this.menuOpen = false;
    this.auth.logout(true);
  }
}
