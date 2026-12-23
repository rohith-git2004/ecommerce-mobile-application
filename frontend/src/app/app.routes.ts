import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { adminAuthGuard } from './core/admin-auth.guard';
import { UserHeaderComponent } from './layout/user-header/user-header.component';
import { AdminHeaderComponent } from './layout/admin-header/admin-header.component';

// Clean separation of User (Shopping) and Admin (E-Commerce Admin + ERP + AI):
//   - User Shopping: /login -> /shop, /shop/product/:id, /shop/payment, /wishlist, /orders, /orders/:id
//   - Admin Portal:  /admin/login -> /admin/dashboard, /admin/products, /admin/orders, /admin/payments,
//                    /admin/customers, /admin/reports, /admin/ai-assistant, /admin/chart-builder, /admin/settings
export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/auth/login/login.page').then((m) => m.LoginPage) },
  { path: 'register', loadComponent: () => import('./pages/auth/register/register.page').then((m) => m.RegisterPage) },
  { path: 'admin/login', loadComponent: () => import('./pages/admin/login/admin-login.page').then((m) => m.AdminLoginPage) },
  {
    path: 'admin',
    component: AdminHeaderComponent,
    canActivate: [adminAuthGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./pages/admin/dashboard/admin-dashboard.page').then((m) => m.AdminDashboardPage) },
      { path: 'products', loadComponent: () => import('./pages/admin/products/admin-products.page').then((m) => m.AdminProductsPage) },
      { path: 'masters', loadComponent: () => import('./pages/admin/masters/admin-masters.page').then((m) => m.AdminMastersPage) },
      { path: 'tax-periods', loadComponent: () => import('./pages/admin/tax-periods/admin-tax-periods.page').then((m) => m.AdminTaxPeriodsPage) },
      { path: 'orders', loadComponent: () => import('./pages/admin/orders/admin-orders.page').then((m) => m.AdminOrdersPage) },
      { path: 'orders/:id', loadComponent: () => import('./pages/admin/orders/admin-order-detail.page').then((m) => m.AdminOrderDetailPage) },
      { path: 'payments', loadComponent: () => import('./pages/admin/payments/admin-payments.page').then((m) => m.AdminPaymentsPage) },
      { path: 'customers', loadComponent: () => import('./pages/admin/customers/admin-customers.page').then((m) => m.AdminCustomersPage) },
      { path: 'customers/:id', loadComponent: () => import('./pages/admin/customers/admin-customer-detail.page').then((m) => m.AdminCustomerDetailPage) },
      { path: 'reports', loadComponent: () => import('./pages/admin/reports/admin-reports.page').then((m) => m.AdminReportsPage) },
      { path: 'ai-assistant', loadComponent: () => import('./pages/admin/ai-assistant/ai-assistant.page').then((m) => m.AiAssistantPage) },
      { path: 'chart-builder', loadComponent: () => import('./pages/admin/chart-builder/chart-builder.page').then((m) => m.ChartBuilderPage) },
      { path: 'report/:slug', loadComponent: () => import('./pages/admin/report/report.page').then((m) => m.ReportPage) },
      { path: 'settings', loadComponent: () => import('./pages/admin/settings/admin-settings.page').then((m) => m.AdminSettingsPage) },
    ],
  },
  {
    path: '',
    component: UserHeaderComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'shop' },
      { path: 'shop', loadComponent: () => import('./pages/user/dashboard/dashboard.page').then((m) => m.ShopPage) },
      { path: 'shop/payment', loadComponent: () => import('./pages/user/payment/payment.page').then((m) => m.PaymentPage) },
      { path: 'shop/product/:id', loadComponent: () => import('./pages/user/product-details/product-details.page').then((m) => m.ProductDetailsPage) },
      { path: 'wishlist', loadComponent: () => import('./pages/user/wishlist/wishlist.page').then((m) => m.WishlistPage) },
      { path: 'orders', loadComponent: () => import('./pages/user/order-status/order-status.page').then((m) => m.OrdersPage) },
      { path: 'orders/:id', loadComponent: () => import('./pages/user/order-details/order-details.page').then((m) => m.OrderDetailsPage) },
      { path: 'profile', loadComponent: () => import('./pages/user/profile/profile.page').then((m) => m.UserProfilePage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
