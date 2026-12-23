import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService, DeliveryAddress } from '../../../core/auth.service';
import { AlertModalService } from '../../../services/alert-modal.service';
import { CartService } from '../shared/cart.service';
import { OrderService } from '../shared/order.service';

@Component({
  selector: 'app-payment-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  styleUrls: ['../shared/common.css', './payment.page.css'],
  templateUrl: './payment.page.html',
})
export class PaymentPage implements OnInit, OnDestroy {
  bill?: any;
  error = '';
  busy = false;
  seconds = 0;

  addresses: DeliveryAddress[] = [];
  selectedAddressId: number | null = null;
  addingAddr = false;
  savingAddr = false;
  newAddr: DeliveryAddress = {
    recipientName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    country: 'UAE',
    isDefault: true,
  };

  private lines: any[] = [];
  private tick?: ReturnType<typeof setInterval>;

  constructor(
    private orders: OrderService,
    private cart: CartService,
    private auth: AuthService,
    private modal: AlertModalService,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  ngOnInit() {
    this.loadAddresses();
    const id = +(this.route.snapshot.queryParamMap.get('order') || 0);
    if (id) return this.run(this.orders.one(id), o => this.start(o));
    this.lines = this.cart.items.map(l => ({ id: l.part.id, qty: l.qty, productCode: l.part.productCode }));
    if (!this.lines.length) { this.error = 'Your cart is empty.'; return; }
    this.run(this.orders.quote(this.lines), b => (this.bill = b));
  }
  ngOnDestroy() { clearInterval(this.tick); }

  loadAddresses(selectId?: number) {
    this.auth.getAddresses().subscribe({
      next: (list) => {
        this.addresses = list || [];
        if (selectId) {
          this.selectedAddressId = selectId;
        } else if (!this.selectedAddressId && this.addresses.length) {
          const def = this.addresses.find((a) => a.isDefault) || this.addresses[0];
          this.selectedAddressId = def.addressId ?? null;
        }
        if (!this.addresses.length) this.openAddAddress();
      },
      error: () => {},
    });
  }

  openAddAddress() {
    this.newAddr = {
      recipientName: this.auth.user?.fullName || '',
      phone: this.auth.user?.phone || '',
      line1: '',
      line2: '',
      city: '',
      country: 'UAE',
      isDefault: this.addresses.length === 0,
    };
    this.addingAddr = true;
  }

  saveNewAddress() {
    if (!this.newAddr.recipientName.trim() || !this.newAddr.line1.trim() || !this.newAddr.city.trim()) {
      this.modal.show('Please enter recipient name, address, and city.', { type: 'warning', autoCloseMs: 2000 });
      return;
    }
    this.savingAddr = true;
    this.auth.addAddress(this.newAddr).subscribe({
      next: (res) => {
        this.savingAddr = false;
        this.addingAddr = false;
        this.modal.show('Delivery address saved.', { type: 'success', autoCloseMs: 1400 });
        this.loadAddresses(res.address?.addressId);
      },
      error: (e) => {
        this.savingAddr = false;
        this.modal.show(e?.error?.message || 'Could not save address.', { type: 'error', autoCloseMs: 2000 });
      },
    });
  }

  get selectedAddress(): DeliveryAddress | undefined {
    return this.addresses.find((a) => a.addressId === this.selectedAddressId);
  }

  get clock() { return Math.floor(this.seconds / 60) + ':' + String(this.seconds % 60).padStart(2, '0'); }

  place() {
    const addr = this.selectedAddress;
    if (!addr) {
      this.modal.show('Please select or add a delivery address first.', { type: 'warning', autoCloseMs: 2000 });
      this.openAddAddress();
      return;
    }
    this.run(this.orders.create(this.lines, addr), o => { this.cart.clear(); this.start(o); });
  }

  pay() {
    this.run(this.orders.testPay(this.bill.id), o => {
      if (o.status === 'CONFIRMED') this.router.navigate(['/orders', o.id], { queryParams: { paid: 1 }, replaceUrl: true });
      else this.start(o);
    });
  }

  private start(o: any) {
    this.bill = o;
    this.seconds = Math.max(0, o.secondsLeft);
    clearInterval(this.tick);
    this.tick = setInterval(() => { if (this.seconds) this.seconds--; }, 1000);
  }
  private run(call: any, done: (r: any) => void) {
    this.busy = true;
    this.error = '';
    call.subscribe({
      next: (r: any) => { this.busy = false; done(r); },
      error: (e: any) => { this.busy = false; this.error = e?.error?.message || 'Something went wrong. Please try again.'; },
    });
  }
}
