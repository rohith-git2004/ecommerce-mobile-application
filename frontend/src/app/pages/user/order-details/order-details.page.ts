import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { LABEL, OrderService, STEPS } from '../shared/order.service';

@Component({
  selector: 'app-order-details-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  styleUrls: ['../shared/common.css', './order-details.page.css'],
  templateUrl: './order-details.page.html',
})
export class OrderDetailsPage implements OnInit, OnDestroy {
  label = LABEL;
  steps = STEPS;
  order?: any;
  error = '';
  paid = false;
  private poll?: ReturnType<typeof setInterval>;

  constructor(private orders: OrderService, private route: ActivatedRoute) {}

  get step() { return STEPS.indexOf(this.order?.status); }

  ngOnInit() {
    const id = +(this.route.snapshot.paramMap.get('id') || 0);
    this.paid = this.route.snapshot.queryParamMap.has('paid');
    const load = () => this.orders.one(id).subscribe({
      next: o => { this.order = o; this.error = ''; },
      error: () => (this.error = 'Could not load this order.'),
    });
    load();
    this.poll = setInterval(load, 10000); // picks up Packed / Shipped / Delivered
  }
  ngOnDestroy() { clearInterval(this.poll); }
}
