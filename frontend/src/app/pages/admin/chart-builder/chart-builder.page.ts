import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { CHART_TYPES, Chart, buildConfig } from '../../../shared/chart';
import { TransactionsService } from '../../../services/transactions.service';
import { Aggregate, Field } from '../../../services/table-api';

type Group = '' | 'd' | 'm' | 't';
type Status = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

const START = { type: 'bar', dim: 'month' as string | null, vals: ['sales', 'purchase'] as string[] };

@Component({
  selector: 'app-chart-builder',
  standalone: true,
  templateUrl: './chart-builder.page.html',
  styleUrl: './chart-builder.page.css',
})
export class ChartBuilderPage implements OnInit, OnDestroy {
  @ViewChild('cv', { static: true }) cv!: ElementRef<HTMLCanvasElement>;

  types = CHART_TYPES;
  fields: Field[] = [];
  b = { ...START, vals: [...START.vals] };
  open: Group = '';          // every group starts closed
  status: Status = 'loading';
  error = '';
  chart?: Chart;

  private data: Aggregate | null = null;
  private dataSub?: Subscription;
  private fieldSub?: Subscription;

  constructor(private tx: TransactionsService) {}

  get dims() { return this.fields.filter((f) => f.t === 'd'); }
  get meas() { return this.fields.filter((f) => f.t === 'm'); }
  get typeName() { return this.types.find((t) => t.k === this.b.type)?.n; }
  name(k: string) { return this.fields.find((f) => f.k === k)?.n || k; }
  used(k: string) { return this.b.dim === k || this.b.vals.includes(k); }

  ngOnInit() {
    this.run(); // the graph starts loading at once, it does not wait for the field list
    this.fieldSub = this.tx.fields().subscribe({
      next: (f) => { this.fields = f; if (this.data) this.draw(); }, // names are now known
      error: () => {},
    });
  }

  toggle(g: Group) { this.open = this.open === g ? '' : g; }

  add(k: string) {
    const f = this.fields.find((x) => x.k === k);
    if (!f) return;
    if (f.t === 'd') this.b.dim = k;
    else if (!this.b.vals.includes(k)) this.b.vals = [...this.b.vals, k];
    this.open = '';
    this.run();
  }

  remove(k: string) {
    if (this.b.dim === k) this.b.dim = null;
    this.b.vals = this.b.vals.filter((v) => v !== k);
    this.run();
  }

  // A new chart type only redraws, it does not ask the server again
  pickType(t: string) {
    this.b.type = t;
    this.open = '';
    if (this.data) this.draw();
  }

  reset() {
    this.b = { ...START, vals: [...START.vals] };
    this.open = '';
    this.run();
  }

  run() {
    this.dataSub?.unsubscribe();
    const { dim, vals } = this.b;
    if (!dim || !vals.length) {
      this.data = null;
      this.chart?.destroy();
      this.chart = undefined;
      this.status = 'idle';
      return;
    }
    this.status = 'loading';
    this.error = '';
    this.dataSub = this.tx.aggregate(dim, [...vals]).subscribe({
      next: (a) => { this.data = a; this.draw(); },
      error: (e) => { this.status = 'error'; this.error = this.message(e); },
    });
  }

  private draw() {
    const a = this.data;
    this.chart?.destroy();
    this.chart = undefined;
    if (!a || !a.labels.length) { this.status = 'empty'; return; }
    this.chart = new Chart(this.cv.nativeElement, buildConfig(this.b.type, a.labels, a.series, this.b.vals.map((v) => this.name(v))));
    this.status = 'ready';
  }

  private message(e: any): string {
    if (e.status === 0) return 'Cannot reach the server.';
    const m: string = e.error?.message || '';
    return /cancel|timeout/i.test(m) ? 'The database took too long. Tap Retry.' : m || 'Could not load the chart.';
  }

  // Drag a field into a box (mouse: anywhere on the row, touch: from the dotted handle)
  down(e: PointerEvent, f: Field) {
    const el = e.currentTarget as HTMLElement;
    if (e.pointerType !== 'mouse' && !(e.target as HTMLElement).closest('.h')) return;

    const sx = e.clientX, sy = e.clientY;
    let ghost: HTMLElement | null = null;
    let over: Element | null = null;

    const move = (ev: PointerEvent) => {
      if (!ghost && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 6) {
        ghost = el.cloneNode(true) as HTMLElement;
        ghost.className += ' ghost';
        ghost.style.width = el.offsetWidth + 'px';
        document.body.appendChild(ghost);
      }
      if (ghost) {
        ghost.style.left = ev.clientX - 30 + 'px';
        ghost.style.top = ev.clientY - 20 + 'px';
        const z = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.zone') || null;
        if (over && over !== z) over.classList.remove('over');
        over = z;
        z?.classList.add('over');
        ev.preventDefault();
      }
    };

    const up = (ev: PointerEvent) => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      if (ghost) {
        ghost.remove();
        over?.classList.remove('over');
        if (document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.zone')) this.add(f.k);
      }
    };

    document.addEventListener('pointermove', move, { passive: false });
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
  }

  ngOnDestroy() {
    this.dataSub?.unsubscribe();
    this.fieldSub?.unsubscribe();
    this.chart?.destroy();
  }
}
