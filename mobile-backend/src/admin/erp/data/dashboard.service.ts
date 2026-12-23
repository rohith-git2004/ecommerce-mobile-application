import { Injectable } from '@nestjs/common';
import { CubeService } from './cube.service';
import { Aggregate } from '../../../common/types';


// "Top 6" chart: the first of these fields that has real values (not just empty "(none)")
const TOP_BY: [string, string][] = [
  ['region', 'Region'],
  ['customer', 'Customer'],
  ['product', 'Product'],
  ['rep', 'Salesperson'],
  ['company', 'Company'],
];

// Everything the first screen needs, in ONE call, straight from the in-memory data
// (see cube.service.ts) - no SQL query runs when the dashboard opens.
@Injectable()
export class DashboardService {
  constructor(private cube: CubeService) {}

  async load(fresh = false) {
    if (fresh) await this.cube.rebuild();               // refresh button: read the database again
    const tx = await this.cube.ready('transactions');   // "please wait" until the first load is done
    const bills = this.cube.peek('outstanding');
    const top = this.topSales(tx);
    return {
      kpi: {
        ...this.cube.totals(tx, 'transactions', ['sales', 'purchase', 'profit']),
        ...(bills ? this.cube.totals(bills, 'outstanding', ['recv', 'pay']) : {}),
      },
      monthly: this.cube.aggregate(tx, 'transactions', 'month', ['sales', 'purchase'], 12),
      top: top.data,
      topBy: top.name,
    };
  }

  private topSales(tx: any): { data: Aggregate | null; name: string } {
    for (const [key, name] of TOP_BY) {
      const a = this.cube.aggregate(tx, 'transactions', key, ['sales'], 8);
      if (!a) continue;
      const keep = a.labels.map((l, i) => i).filter((i) => a.labels[i] !== '(none)' && a.series[0][i] > 0).slice(0, 6);
      if (keep.length >= 2) return { name, data: { labels: keep.map((i) => a.labels[i]), series: [keep.map((i) => a.series[0][i])] } };
    }
    return { data: null, name: 'Region' };
  }
}
