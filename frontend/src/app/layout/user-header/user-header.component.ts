import { Component, OnInit } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { SideMenuComponent } from '../side-menu/side-menu.component';

// Customer / Shopping header & layout: top bar, profile popup, side menu.
@Component({
  selector: 'app-user-header',
  standalone: true,
  imports: [RouterOutlet, SideMenuComponent],
  templateUrl: './user-header.component.html',
  styleUrl: './user-header.component.css',
})
export class UserHeaderComponent implements OnInit {
  menuOpen = false;
  popOpen = false;

  constructor(public auth: AuthService, public router: Router) {}

  ngOnInit() {
    if (!this.auth.user) this.auth.loadUser().subscribe({ error: () => {} });
  }

  goProfile() {
    this.popOpen = false;
    this.router.navigateByUrl('/profile');
  }

  logout() {
    this.popOpen = false;
    this.auth.logout();
  }
}
