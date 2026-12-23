import { Component } from '@angular/core';
import { AlertModalService } from '../../services/alert-modal.service';

@Component({
  selector: 'app-alert-modal',
  standalone: true,
  template: `
    @if (modal.state.open) {
      <div class="am-backdrop" (click)="modal.close(false)" role="dialog" aria-modal="true">
        <div class="am-card" (click)="$event.stopPropagation()">
          <div class="am-icon" [class]="modal.state.type">
            @switch (modal.state.type) {
              @case ('success') { &#10003; }
              @case ('error') { &#10005; }
              @case ('warning') { ! }
              @default { i }
            }
          </div>
          <h3>{{ modal.state.title }}</h3>
          <p>{{ modal.state.message }}</p>

          @if (modal.state.mode === 'confirm') {
            <div class="am-actions">
              <button type="button" class="am-btn" (click)="modal.close(false)">Cancel</button>
              <button
                type="button"
                class="am-btn"
                [class.danger]="modal.state.danger"
                [class.primary]="!modal.state.danger"
                (click)="modal.close(true)"
              >
                {{ modal.state.confirmText }}
              </button>
            </div>
          } @else {
            <div class="am-actions">
              <button type="button" class="am-btn primary" (click)="modal.close(true)">OK</button>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .am-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2000;
      background: rgba(15, 23, 42, 0.45);
      backdrop-filter: blur(3px);
      display: grid;
      place-items: center;
      padding: max(14px, env(safe-area-inset-top)) 16px max(14px, env(safe-area-inset-bottom));
      animation: amFade 0.16s ease-out;
    }
    .am-card {
      width: 100%;
      max-width: min(340px, calc(100vw - 32px));
      max-height: 85dvh;
      overflow-y: auto;
      background: #ffffff;
      border-radius: 16px;
      padding: 20px 18px 16px;
      text-align: center;
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.24);
      animation: amPop 0.18s ease-out;
    }
    .am-icon {
      width: 42px;
      height: 42px;
      margin: 0 auto 10px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      font-size: 19px;
      font-weight: 800;
    }
    .am-icon.info { background: #eff6ff; color: #2563eb; }
    .am-icon.success { background: #dcfce7; color: #16a34a; }
    .am-icon.warning { background: #fef3c7; color: #d97706; }
    .am-icon.error { background: #fee2e2; color: #dc2626; }
    h3 { margin: 0 0 6px; font-size: 17px; font-weight: 700; color: #0f172a; }
    p { margin: 0 0 16px; font-size: 13.5px; line-height: 1.45; color: #475569; word-break: break-word; }
    .am-actions { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; }
    .am-btn {
      flex: 1 1 100px;
      max-width: 140px;
      min-height: 38px;
      padding: 8px 14px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      background: #fff;
      color: #0f172a;
      font: inherit;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .am-btn:hover { background: #f8fafc; }
    .am-btn.primary { background: #0756b0; border-color: #0756b0; color: #fff; }
    .am-btn.primary:hover { background: #06459a; }
    .am-btn.danger { background: #dc2626; border-color: #dc2626; color: #fff; }
    .am-btn.danger:hover { background: #b91c1c; }
    @media (max-width: 480px) {
      .am-card { max-width: min(310px, calc(100vw - 28px)); padding: 18px 16px 14px; border-radius: 14px; }
      .am-icon { width: 38px; height: 38px; font-size: 17px; }
      h3 { font-size: 16px; }
      p { font-size: 13px; margin-bottom: 14px; }
    }
    @keyframes amFade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes amPop { from { opacity: 0; transform: scale(0.94); } to { opacity: 1; transform: scale(1); } }
  `],
})
export class AlertModalComponent {
  constructor(public modal: AlertModalService) {}
}
