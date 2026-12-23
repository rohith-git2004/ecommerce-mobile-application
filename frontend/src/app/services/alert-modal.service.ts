import { Injectable } from '@angular/core';

export type AlertType = 'info' | 'success' | 'error' | 'warning';

export interface AlertModalState {
  open: boolean;
  mode: 'alert' | 'confirm';
  type: AlertType;
  title: string;
  message: string;
  confirmText: string;
  danger: boolean;
}

@Injectable({ providedIn: 'root' })
export class AlertModalService {
  state: AlertModalState = {
    open: false,
    mode: 'alert',
    type: 'info',
    title: '',
    message: '',
    confirmText: 'Confirm',
    danger: false,
  };

  private timer: any;
  private resolver?: (ok: boolean) => void;

  show(
    message: string,
    opts: { title?: string; type?: AlertType; autoCloseMs?: number } = {},
  ) {
    this.clearTimers();
    this.resolvePending(false);

    const type = opts.type || 'info';
    const defaultTitles: Record<AlertType, string> = {
      info: 'Notice',
      success: 'Success',
      error: 'Error',
      warning: 'Warning',
    };

    this.state = {
      open: true,
      mode: 'alert',
      type,
      title: opts.title || defaultTitles[type],
      message,
      confirmText: 'OK',
      danger: false,
    };

    const ms = opts.autoCloseMs ?? 1800;
    if (ms > 0) {
      this.timer = setTimeout(() => this.close(true), ms);
    }
  }

  confirm(
    message: string,
    opts: { title?: string; confirmText?: string; danger?: boolean } = {},
  ): Promise<boolean> {
    this.clearTimers();
    this.resolvePending(false);

    this.state = {
      open: true,
      mode: 'confirm',
      type: opts.danger ? 'warning' : 'info',
      title: opts.title || 'Confirm Action',
      message,
      confirmText: opts.confirmText || 'Confirm',
      danger: opts.danger ?? true,
    };

    return new Promise<boolean>((resolve) => {
      this.resolver = resolve;
    });
  }

  close(result = false) {
    this.clearTimers();
    this.state = { ...this.state, open: false };
    this.resolvePending(result);
  }

  private clearTimers() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  private resolvePending(result: boolean) {
    if (this.resolver) {
      const fn = this.resolver;
      this.resolver = undefined;
      fn(result);
    }
  }
}
