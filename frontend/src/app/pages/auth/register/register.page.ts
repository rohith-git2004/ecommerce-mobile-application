import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './register.page.html',
  styleUrl: './register.page.css',
})
export class RegisterPage {
  fullName = '';
  email = '';
  password = '';
  confirmPassword = '';

  showPw = false;
  showConfirm = false;
  busy = false;
  error = '';

  constructor(private auth: AuthService, private router: Router) {
    if (auth.loggedIn) router.navigateByUrl('/shop');
  }

  submit() {
    if (!this.fullName.trim() || !this.email.trim()) {
      this.error = 'Please enter your full name and email address.';
      return;
    }
    if (this.password.length < 6) {
      this.error = 'Password must be at least 6 characters.';
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.error = 'Passwords do not match. Please re-enter.';
      return;
    }
    this.error = '';
    this.busy = true;
    this.auth.register({
      fullName: this.fullName.trim(),
      email: this.email.trim(),
      password: this.password,
      confirmPassword: this.confirmPassword,
    }).subscribe({
      next: () => this.router.navigateByUrl('/shop'),
      error: (e) => {
        this.busy = false;
        this.error = e.status === 0 ? 'Cannot reach the server.' : e.error?.message || 'Registration failed.';
      },
    });
  }
}
