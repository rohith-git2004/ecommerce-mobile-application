import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { MENU, MenuItem } from '../../core/menu';

// The menu is built from core/menu.ts - to add a menu line, edit that file only.
//
// NOTE on the blinking/ghosting bug seen on Android:
// the drawer used to have class="glass" (the shared frosted-glass look from styles.css),
// which applies `backdrop-filter: blur(22px) saturate(1.9)` to the WHOLE drawer. That drawer
// is tall, scrolls, and its height keeps changing as menu groups open/close - so Android's
// WebView had to re-blur a large, constantly-reflowing area on every frame. On weaker/mid-range
// phones that is too expensive and the GPU drops/corrupts frames: rows blink, text goes blank
// for a frame, a blurred "ghost" rectangle is left behind - exactly what the video showed.
// Fix: the drawer no longer uses backdrop-filter at all. Its own background (a plain translucent
// gradient, no blur) gives the same look for a fraction of the GPU cost. The dark overlay behind
// it (`.scrim`) keeps a light blur since that one is static (not scrolling/reflowing), so it stays.
@Component({
  selector: 'app-side-menu',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './side-menu.component.html',
  styleUrl: './side-menu.component.css',
})
export class SideMenuComponent {
  @Input() open = false;
  @Output() closed = new EventEmitter<void>();
  menu = MENU;
  private expanded = new Set<MenuItem>();

  constructor(private router: Router, private auth: AuthService) {}

  isOpen(m: MenuItem) { return this.expanded.has(m); }
  toggle(m: MenuItem) { this.expanded.has(m) ? this.expanded.delete(m) : this.expanded.add(m); }
  isCurrent(m: MenuItem) { return !!m.path && this.router.url === m.path; }

  go(m: MenuItem) {
    this.closed.emit();
    if (m.action === 'logout') return this.auth.logout();
    if (m.path) this.router.navigateByUrl(m.path);
  }
}
