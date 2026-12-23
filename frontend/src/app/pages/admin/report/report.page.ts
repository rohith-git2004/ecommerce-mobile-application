import { Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

// Placeholder for every menu item built with R('...') in core/menu.ts.
// To build a real report: copy this folder, give it its own route (see app.routes.ts).
@Component({
  selector: 'app-report',
  standalone: true,
  templateUrl: './report.page.html',
  styleUrl: './report.page.css',
})
export class ReportPage {
  title = '';

  constructor(route: ActivatedRoute) {
    route.paramMap.subscribe((p) => {
      const slug = p.get('slug') || '';
      this.title = slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    });
  }
}
