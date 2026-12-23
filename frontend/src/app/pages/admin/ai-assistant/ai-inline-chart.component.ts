import { Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import { AiChart } from '../../../services/ai.service';
import { Chart, buildConfig } from '../../../shared/chart';

@Component({
  selector: 'app-ai-inline-chart',
  standalone: true,
  template: `
    <div class="chart-wrap">
      <div class="chart-title">{{ chart.title }}</div>
      <div class="cv"><canvas #cv></canvas></div>
    </div>
  `,
  styles: [`
    .chart-wrap {
      margin-top: 10px;
      padding: 10px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.9);
      border: 1px solid rgba(42, 149, 228, 0.16);
      max-width: 100%;
      overflow: hidden;
    }
    .chart-title {
      font-size: 12px;
      font-weight: 700;
      color: var(--mute);
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      overflow-wrap: anywhere;
    }
    .cv {
      position: relative;
      width: 100%;
      height: 190px;
    }
    @media (min-width: 480px) {
      .cv { height: 215px; }
    }
    @media (min-width: 760px) {
      .cv { height: 245px; }
    }
  `],
})
export class AiInlineChartComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) chart!: AiChart;
  @ViewChild('cv', { static: true }) cv!: ElementRef<HTMLCanvasElement>;
  private instance?: Chart;

  ngOnChanges() {
    this.instance?.destroy();
    if (this.chart?.labels?.length && this.chart?.series?.length) {
      this.instance = new Chart(
        this.cv.nativeElement,
        buildConfig(this.chart.type, this.chart.labels, this.chart.series, this.chart.names),
      );
    }
  }

  ngOnDestroy() {
    this.instance?.destroy();
  }
}
