import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { LABEL, OrderService } from '../shared/order.service';

@Component({
  selector: 'app-orders-page',
  standalone: true,
  imports: [CommonModule, RouterModule],
  styleUrls: ['../shared/common.css', './order-status.page.css'],
  templateUrl: './order-status.page.html',
})
export class OrdersPage implements OnInit {
  label = LABEL;
  list?: any[];
  error = '';
  constructor(private orders: OrderService) {}
  ngOnInit() {
    this.orders.list().subscribe({ next: r => (this.list = r), error: () => (this.error = 'Could not load your orders.') });
  }
}
