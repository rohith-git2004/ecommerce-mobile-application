import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AuthService, DeliveryAddress } from '../../../core/auth.service';
import { AlertModalService } from '../../../services/alert-modal.service';

@Component({
  selector: 'app-user-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './profile.page.html',
  styleUrls: ['../shared/common.css', './profile.page.css'],
})
export class UserProfilePage implements OnInit {
  fullName = '';
  email = '';
  phone = '';
  newPassword = '';
  confirmPassword = '';
  saving = false;
  error = '';

  addresses: DeliveryAddress[] = [];
  addrOpen = false;
  addrBusy = false;
  addrForm: DeliveryAddress = {
    recipientName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    country: 'UAE',
    addressType: 'Shipping',
    isDefault: true,
  };

  constructor(private auth: AuthService, private modal: AlertModalService) {}

  ngOnInit() {
    this.auth.loadUser().subscribe({
      next: (u) => {
        this.fullName = u.fullName || '';
        this.email = u.email || '';
        this.phone = u.phone || '';
        this.addrForm.recipientName = this.fullName;
        this.addrForm.phone = this.phone;
      },
      error: () => {
        this.fullName = this.auth.user?.fullName || '';
        this.email = this.auth.user?.email || '';
        this.phone = this.auth.user?.phone || '';
      },
    });
    this.loadAddresses();
  }

  loadAddresses() {
    this.auth.getAddresses().subscribe({
      next: (list) => (this.addresses = list || []),
      error: () => {},
    });
  }

  saveProfile() {
    this.error = '';
    if (!this.fullName.trim() || !this.email.trim()) {
      this.error = 'Full name and email are required.';
      return;
    }
    if (this.newPassword && this.newPassword !== this.confirmPassword) {
      this.error = 'New passwords do not match.';
      return;
    }
    this.saving = true;
    this.auth.updateProfile({
      fullName: this.fullName.trim(),
      email: this.email.trim(),
      phone: this.phone.trim(),
      newPassword: this.newPassword || undefined,
      confirmPassword: this.confirmPassword || undefined,
    }).subscribe({
      next: (res) => {
        this.saving = false;
        this.newPassword = '';
        this.confirmPassword = '';
        this.modal.show(res.message || 'Profile updated.', { type: 'success', autoCloseMs: 1800 });
      },
      error: (e) => {
        this.saving = false;
        this.error = e.error?.message || 'Could not update profile.';
      },
    });
  }

  openAddAddress() {
    this.addrForm = {
      recipientName: this.fullName || '',
      phone: this.phone || '',
      line1: '',
      line2: '',
      city: '',
      state: '',
      country: 'UAE',
      addressType: 'Shipping',
      isDefault: this.addresses.length === 0,
    };
    this.addrOpen = true;
  }

  saveAddress() {
    if (!this.addrForm.recipientName.trim() || !this.addrForm.line1.trim() || !this.addrForm.city.trim()) {
      this.modal.show('Please enter recipient name, address line, and city.', { type: 'warning', autoCloseMs: 2000 });
      return;
    }
    this.addrBusy = true;
    this.auth.addAddress(this.addrForm).subscribe({
      next: (res) => {
        this.addrBusy = false;
        this.addrOpen = false;
        this.modal.show(res.message || 'Address added.', { type: 'success', autoCloseMs: 1600 });
        this.loadAddresses();
      },
      error: (e) => {
        this.addrBusy = false;
        this.modal.show(e.error?.message || 'Could not save address.', { type: 'error', autoCloseMs: 2000 });
      },
    });
  }

  makeDefault(id?: number) {
    if (!id) return;
    this.auth.setDefaultAddress(id).subscribe({
      next: () => {
        this.modal.show('Default delivery address updated.', { type: 'success', autoCloseMs: 1400 });
        this.loadAddresses();
      },
    });
  }

  async deleteAddr(id?: number) {
    if (!id) return;
    const ok = await this.modal.confirm('Remove this saved delivery address?', {
      title: 'Delete Address',
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    this.auth.deleteAddress(id).subscribe({
      next: () => {
        this.modal.show('Address removed.', { type: 'success', autoCloseMs: 1400 });
        this.loadAddresses();
      },
    });
  }
}
