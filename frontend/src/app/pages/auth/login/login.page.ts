import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth.service';
import { AlertModalService } from '../../../services/alert-modal.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './login.page.html',
  styleUrl: './login.page.css',
})
export class LoginPage {
  email = '';
  password = '';
  keep = false;
  show = false;
  error = '';
  busy = false;

  constructor(private auth: AuthService, private router: Router, private modal: AlertModalService) {
    if (auth.loggedIn) router.navigateByUrl('/shop');
  }

  submit() {
    if (!this.email.trim() || !this.password) {
      this.error = 'Enter your email and password to continue.';
      return;
    }
    this.error = '';
    this.busy = true;
    this.auth.login(this.email.trim(), this.password, this.keep).subscribe({
      next: () => this.router.navigateByUrl('/shop'),
      error: (e) => {
        this.busy = false;
        this.error = e.status === 0 ? 'Cannot reach the server. Check the server address.' : e.error?.message || 'Login failed';
      },
    });
  }

  forgot() {
    this.modal.show('Password reset will be connected to the backend later.', { title: 'Forgot Password', type: 'info', autoCloseMs: 2000 });
  }
}
