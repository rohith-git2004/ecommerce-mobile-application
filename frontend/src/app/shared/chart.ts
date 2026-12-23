import { Chart, ChartConfiguration, registerables } from 'chart.js';

Chart.register(...registerables);
Chart.defaults.color = '#35546d';
Chart.defaults.borderColor = 'rgba(60,120,170,.12)';
Chart.defaults.font.family = '"Segoe UI",Roboto,sans-serif';
if (window.innerWidth < 420) Chart.defaults.font.size = 11;

export { Chart };

export const PAL = ['#2f7fd8', '#f0a23a', '#26b5a2', '#7a72dc', '#e8707a', '#6fc27a', '#1d4f9c'];

export const CHART_TYPES = [
  { k: 'bar', n: 'Bar' }, { k: 'hbar', n: 'Horizontal bar' }, { k: 'stacked', n: 'Stacked bar' },
  { k: 'line', n: 'Line' }, { k: 'area', n: 'Area' }, { k: 'pie', n: 'Pie' },
  { k: 'doughnut', n: 'Doughnut' }, { k: 'polarArea', n: 'Polar area' }, { k: 'radar', n: 'Radar' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const full = new Intl.NumberFormat('en-IN');
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

// "2025-03" -> "Mar '25"; long names are cut so the axis stays clean on a phone
function short(label: any, max: number): string {
  const s = String(label ?? '');
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  if (m) return `${MONTHS[+m[2] - 1] || m[2]} '${m[1].slice(2)}`;
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function longName(label: any): string {
  const s = String(label ?? '');
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  return m ? `${MONTHS[+m[2] - 1] || m[2]} ${m[1]}` : s;
}

// soft colour fade under line / area graphs
function fade(ctx: any, color: string) {
  const area = ctx.chart.chartArea;
  if (!area) return color + '33';
  const g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
  g.addColorStop(0, color + '66');
  g.addColorStop(1, color + '05');
  return g;
}

export function buildConfig(type: string, labels: string[], series: number[][], names: string[]): ChartConfiguration {
  const circ = ['pie', 'doughnut', 'polarArea'].includes(type);
  const lineLike = ['line', 'area', 'radar'].includes(type);
  const horiz = type === 'hbar';

  const datasets: any[] = circ
    ? [{ label: names[0], data: series[0], backgroundColor: labels.map((_, i) => PAL[i % PAL.length]), borderColor: '#fff', borderWidth: 2, hoverOffset: 8 }]
    : series.map((data, i) => {
        const c = PAL[i % PAL.length];
        return {
          label: names[i], data,
          borderColor: c,
          backgroundColor: lineLike ? (ctx: any) => fade(ctx, c) : c + 'cc',
          borderWidth: lineLike ? 2.5 : 1,
          borderRadius: lineLike ? 0 : 6,
          maxBarThickness: 40,
          fill: type === 'area' || type === 'radar',
          tension: 0.35,
          pointRadius: lineLike ? 3 : 0,
          pointHoverRadius: 5,
          pointBackgroundColor: '#fff',
          pointBorderColor: c,
          pointBorderWidth: 2,
        };
      });

  const options: any = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 700, easing: 'easeOutQuart' },
    layout: { padding: { top: 4, right: 6 } },
    interaction: { mode: circ ? 'nearest' : 'index', intersect: false },
    plugins: {
      legend: {
        display: circ || series.length > 1,
        position: circ ? 'bottom' : 'top',
        labels: { usePointStyle: true, boxWidth: 8, padding: 14 },
      },
      tooltip: {
        callbacks: {
          title: (items: any[]) => longName(items[0]?.label),
          label: (c: any) => {
            const p = c.parsed;
            const v = typeof p === 'number' ? p : horiz ? p.x : p.r ?? p.y;
            return ` ${circ ? c.label : c.dataset.label}: ${full.format(v)}`;
          },
        },
      },
    },
  };

  if (type === 'doughnut') options.cutout = '62%';

  if (type === 'radar' || type === 'polarArea') {
    options.scales = { r: { ticks: { callback: (v: any) => compact.format(+v), backdropColor: 'transparent', maxTicksLimit: 5 } } };
  } else if (!circ) {
    const value: any = {
      beginAtZero: true,
      ticks: { callback: (v: any) => compact.format(+v), maxTicksLimit: 6 },
    };
    const category: any = {
      grid: { display: false },
      ticks: {
        autoSkip: true, maxRotation: horiz ? 0 : 40,
        callback(this: any, v: any) { return short(this.getLabelForValue(v), horiz ? 18 : 12); },
      },
    };
    if (type === 'stacked') { value.stacked = true; category.stacked = true; }
    options.scales = horiz ? { x: value, y: category } : { x: category, y: value };
  }

  const t = ({ hbar: 'bar', stacked: 'bar', area: 'line' } as any)[type] || type;
  if (horiz) options.indexAxis = 'y';
  return { type: t, data: { labels, datasets }, options } as ChartConfiguration;
}
