import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../../services/admin-api.service';
import { AlertModalService } from '../../../services/alert-modal.service';

const LABELS: Record<string, string> = {
  StoreName: 'Store Name',
  SupportEmail: 'Support Email',
  SupportPhone: 'Support Phone / WhatsApp',
  StoreAddress: 'Warehouse / Store Address',
  Currency: 'Default Currency',
  VatRate: 'Default VAT Rate (%)',
  DeliveryCharge: 'Standard Delivery Charge',
  FreeDeliveryThreshold: 'Free Delivery Threshold',
  LowStockThreshold: 'Low Stock Alert Threshold',
  OrderExpiryMinutes: 'Payment Expiry Window (Minutes)',
  AllowCod: 'Enable Cash on Delivery (COD)',
  AllowOnlinePayment: 'Enable Online Payment',
};

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-settings.page.html',
  styleUrl: './admin-settings.page.css',
})
export class AdminSettingsPage implements OnInit {
  settings: any[] = [];
  saving = false;
  notice = '';
  error = '';

  constructor(private api: AdminApiService, private modal: AlertModalService) {}

  ngOnInit() {
    this.api.getSettings().subscribe({
      next: (s) => (this.settings = s || []),
      error: (e) => (this.error = e.error?.message || 'Failed to load settings.'),
    });
  }

  get categories(): string[] {
    const order = ['Store', 'Finance', 'Shipping', 'Payments', 'Orders', 'Inventory', 'General'];
    const set = new Set(this.settings.map((s) => s.category || 'General'));
    return [...set].sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }

  byCategory(cat: string) {
    return this.settings.filter((s) => (s.category || 'General') === cat);
  }

  labelFor(key: string) {
    return LABELS[key] || key;
  }

  isBool(s: any) {
    return s.settingKey === 'AllowCod' || s.settingKey === 'AllowOnlinePayment';
  }

  toggleBool(s: any) {
    s.settingValue = s.settingValue === 'true' ? 'false' : 'true';
  }

  save() {
    this.saving = true;
    this.notice = '';
    this.error = '';
    this.api.saveSettings(this.settings).subscribe({
      next: (res) => {
        this.saving = false;
        const msg = res.message || 'Settings saved.';
        this.notice = msg;
        this.modal.show(msg, { type: 'success', autoCloseMs: 1800 });
      },
      error: (e) => {
        this.saving = false;
        this.error = e.error?.message || 'Could not save settings.';
      },
    });
  }
}
