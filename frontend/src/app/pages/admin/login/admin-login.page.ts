import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminAuthService } from '../../../core/admin-auth.service';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './admin-login.page.html',
  styleUrl: './admin-login.page.css',
})
export class AdminLoginPage {
  email = '';
  password = '';
  show = false;
  error = '';
  busy = false;

  constructor(private auth: AdminAuthService, private router: Router) {
    if (auth.loggedIn) router.navigateByUrl('/admin/dashboard');
  }

  submit() {
    if (!this.email.trim() || !this.password) {
      this.error = 'Please enter both email and password.';
      return;
    }
    this.error = '';
    this.busy = true;
    this.auth.login(this.email.trim(), this.password).subscribe({
      next: () => this.router.navigateByUrl('/admin/dashboard'),
      error: (err) => {
        this.busy = false;
        this.error = err.status === 0 ? 'Cannot reach server.' : err.error?.message || 'Login failed.';
      },
    });
  }
}
