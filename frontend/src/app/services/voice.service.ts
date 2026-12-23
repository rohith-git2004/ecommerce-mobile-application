import { Injectable, NgZone } from '@angular/core';

declare global {
  interface Window {
    EuroCloudVoice?: {
      isTtsAvailable(): boolean;
      speak(text: string): void;
      stopSpeak(): void;
      hasMicPermission(): boolean;
      requestMicPermission(): void;
      isSpeechAvailable(): boolean;
      startNativeSpeech(): void;
      stopNativeSpeech(): void;
      openAppSettings(): void;
    };
    __ecAndroidTtsDone?: () => void;
    __ecAndroidMicPermission?: (state: string) => void;
    __ecAndroidSpeechReady?: () => void;
    __ecAndroidSpeechResult?: (text: string, isFinal: boolean) => void;
    __ecAndroidSpeechError?: (code: string) => void;
  }
}

export type MicPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unavailable' | 'unsupported';

export interface VoiceCallbacks {
  onInterim?: (text: string) => void;
  onFinal?: (text: string) => void;
  onNotice?: (message: string, tone?: 'info' | 'error') => void;
  onStateChange?: () => void;
  onSpeakDone?: () => void;
}

@Injectable({ providedIn: 'root' })
export class VoiceService {
  listening = false;
  requestingMic = false;
  speakingId: number | null = null;
  micState: MicPermissionState = 'unknown';

  readonly webSttSupported =
    typeof window !== 'undefined' &&
    !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  readonly webTtsSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  private recognition: any = null;
  private activeMicStream: MediaStream | null = null;
  private usingNativeSpeech = false;
  private usingNativeTts = false;
  private suppressVoiceSend = false;
  private callbacks: VoiceCallbacks = {};

  constructor(private zone: NgZone) {}

  get canOpenAndroidSettings(): boolean {
    return typeof window !== 'undefined' && typeof window.EuroCloudVoice?.openAppSettings === 'function';
  }

  get hasNativeSpeech(): boolean {
    return typeof window !== 'undefined' && !!window.EuroCloudVoice?.isSpeechAvailable?.();
  }

  get hasNativeTts(): boolean {
    return typeof window !== 'undefined' && !!window.EuroCloudVoice?.isTtsAvailable?.();
  }

  attach(callbacks: VoiceCallbacks) {
    this.callbacks = callbacks;
    this.bindAndroidCallbacks();
    this.refreshPermissionState();
  }

  detach() {
    this.stopListening(true);
    this.stopSpeaking();
    this.releaseMicStream();
    this.callbacks = {};
    delete window.__ecAndroidTtsDone;
    delete window.__ecAndroidMicPermission;
    delete window.__ecAndroidSpeechReady;
    delete window.__ecAndroidSpeechResult;
    delete window.__ecAndroidSpeechError;
  }

  async toggleListening() {
    if (this.listening) {
      this.stopListening(false);
      return;
    }
    if (this.requestingMic) return;

    this.stopSpeaking();

    const androidBridge = window.EuroCloudVoice;
    const isAndroidApp = !!androidBridge;

    if (!isAndroidApp && !window.isSecureContext && !['localhost', '127.0.0.1'].includes(location.hostname)) {
      this.micState = 'unsupported';
      this.emitNotice('Microphone access requires HTTPS (or localhost). You can still type your question below.', 'error');
      this.emitState();
      return;
    }

    const canGetUserMedia = !!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
    if (!canGetUserMedia && !this.webSttSupported && !this.hasNativeSpeech) {
      this.micState = 'unsupported';
      this.emitNotice('Voice input is not supported on this browser. Try Chrome, Edge, Safari, or type below.', 'error');
      this.emitState();
      return;
    }

    await this.refreshPermissionState();
    if (this.micState === 'denied' && !(isAndroidApp && androidBridge.hasMicPermission())) {
      this.showDeniedInstructions();
      return;
    }

    this.requestingMic = true;
    this.emitNotice('Requesting microphone permission…', 'info');
    this.emitState();

    let granted = false;
    try {
      if (canGetUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.activeMicStream = stream;
        this.releaseMicStream();
        this.micState = 'granted';
        granted = true;
      } else if (isAndroidApp) {
        granted = await this.requestAndroidPermission();
      } else if (this.webSttSupported) {
        granted = true;
      }
    } catch (err: any) {
      this.releaseMicStream();
      this.handleMicError(err);
      return;
    } finally {
      this.requestingMic = false;
      this.emitState();
    }

    if (!granted) return;

    if (this.webSttSupported) {
      this.startWebSpeechRecognition();
    } else if (this.hasNativeSpeech) {
      this.usingNativeSpeech = true;
      this.suppressVoiceSend = false;
      this.listening = true;
      this.emitNotice('Starting microphone…', 'info');
      this.emitState();
      androidBridge!.startNativeSpeech();
    } else {
      this.emitNotice('Microphone permission granted, but speech-to-text is not supported in this browser. Please type your question.', 'error');
      this.emitState();
    }
  }

  stopListening(discard = false) {
    this.suppressVoiceSend = discard;
    if (this.usingNativeSpeech) {
      window.EuroCloudVoice?.stopNativeSpeech();
      this.usingNativeSpeech = false;
    }
    if (this.recognition) {
      try { this.recognition.stop(); } catch {}
    }
    this.listening = false;
    this.releaseMicStream();
    this.emitState();
  }

  speak(messageId: number, text: string) {
    const clean = (text || '').trim();
    if (!clean) return;
    this.stopSpeaking();

    if (this.hasNativeTts) {
      this.usingNativeTts = true;
      this.speakingId = messageId;
      this.emitState();
      window.EuroCloudVoice!.speak(clean);
      return;
    }

    if (this.webTtsSupported) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(clean);
        u.lang = 'en-US';
        u.rate = 1.0;
        u.onend = () => this.zone.run(() => this.finishSpeaking());
        u.onerror = () => this.zone.run(() => this.finishSpeaking());
        this.speakingId = messageId;
        this.emitState();
        window.speechSynthesis.speak(u);
        return;
      } catch {}
    }

    this.speakingId = null;
    this.emitNotice('Audio playback is not supported on this device/browser.', 'error');
    this.emitState();
  }

  stopSpeaking() {
    this.speakingId = null;
    if (this.usingNativeTts) {
      this.usingNativeTts = false;
      try { window.EuroCloudVoice?.stopSpeak(); } catch {}
    }
    if (this.webTtsSupported) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    this.emitState();
  }

  openAppSettings() {
    window.EuroCloudVoice?.openAppSettings();
  }

  private bindAndroidCallbacks() {
    window.__ecAndroidTtsDone = () => {
      this.zone.run(() => this.finishSpeaking());
    };

    window.__ecAndroidSpeechReady = () => {
      this.zone.run(() => {
        this.listening = true;
        this.emitNotice('Listening… speak your ERP question now.', 'info');
        this.emitState();
      });
    };

    window.__ecAndroidSpeechResult = (text: string, isFinal: boolean) => {
      this.zone.run(() => {
        const cleaned = (text || '').trim();
        if (cleaned) {
          this.callbacks.onInterim?.(cleaned);
        }
        if (isFinal) {
          this.listening = false;
          this.usingNativeSpeech = false;
          const shouldSend = !this.suppressVoiceSend;
          this.suppressVoiceSend = false;
          if (shouldSend && cleaned) {
            this.callbacks.onFinal?.(cleaned);
          } else {
            this.emitNotice('No speech detected. Tap the microphone and try again.', 'info');
          }
        } else if (cleaned) {
          this.emitNotice(`Listening: "${cleaned}"`, 'info');
        }
        this.emitState();
      });
    };

    window.__ecAndroidSpeechError = (code: string) => {
      this.zone.run(() => {
        this.listening = false;
        this.usingNativeSpeech = false;
        if (code === 'not-allowed') {
          this.micState = 'denied';
          this.showDeniedInstructions();
        } else if (code === 'no-speech') {
          this.emitNotice('No speech was detected. Tap the microphone and try again.', 'info');
        } else {
          this.emitNotice('Voice recognition could not complete. You can type your question or try again.', 'error');
        }
        this.emitState();
      });
    };
  }

  private requestAndroidPermission(): Promise<boolean> {
    const bridge = window.EuroCloudVoice;
    if (!bridge) return Promise.resolve(false);
    if (bridge.hasMicPermission()) {
      this.micState = 'granted';
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      window.__ecAndroidMicPermission = (state: string) => {
        this.zone.run(() => {
          if (state === 'granted') {
            this.micState = 'granted';
            resolve(true);
          } else {
            this.micState = 'denied';
            this.showDeniedInstructions();
            resolve(false);
          }
          this.emitState();
        });
      };
      bridge.requestMicPermission();
    });
  }

  private startWebSpeechRecognition() {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    this.recognition = rec;
    this.usingNativeSpeech = false;
    this.suppressVoiceSend = false;

    let finalText = '';
    let latestHeard = '';
    this.listening = true;
    this.emitNotice('Listening… speak your ERP question now.', 'info');
    this.emitState();

    rec.onresult = (ev: any) => {
      this.zone.run(() => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) finalText += t + ' ';
          else interim += t;
        }
        latestHeard = (finalText + interim).trim();
        if (latestHeard) {
          this.callbacks.onInterim?.(latestHeard);
          this.emitNotice(`Listening: "${latestHeard}"`, 'info');
        }
        this.emitState();
      });
    };

    rec.onerror = (ev: any) => {
      this.zone.run(() => {
        this.listening = false;
        this.recognition = null;
        this.releaseMicStream();
        const err = ev?.error;
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          this.micState = 'denied';
          this.showDeniedInstructions();
        } else if (err === 'audio-capture') {
          this.micState = 'unavailable';
          this.emitNotice('No working microphone was detected or it is busy in another app.', 'error');
        } else if (err === 'no-speech') {
          this.emitNotice('No speech was detected. Tap the microphone and try again.', 'info');
        } else if (err !== 'aborted') {
          if (this.hasNativeSpeech) {
            this.usingNativeSpeech = true;
            this.suppressVoiceSend = false;
            this.listening = true;
            this.emitNotice('Switching to device speech recognition…', 'info');
            window.EuroCloudVoice!.startNativeSpeech();
          } else {
            this.emitNotice('Voice input stopped. You can type your question or try again.', 'error');
          }
        }
        this.emitState();
      });
    };

    rec.onend = () => {
      this.zone.run(() => {
        this.listening = false;
        this.recognition = null;
        this.releaseMicStream();
        const captured = (finalText || latestHeard).trim();
        const shouldSend = !this.suppressVoiceSend;
        this.suppressVoiceSend = false;
        if (shouldSend && captured) {
          this.callbacks.onFinal?.(captured);
        } else {
          this.emitNotice('', 'info');
        }
        this.emitState();
      });
    };

    try {
      rec.start();
    } catch {
      this.listening = false;
      this.recognition = null;
      this.releaseMicStream();
      this.emitNotice('Could not start speech recognition. Please try again or type below.', 'error');
      this.emitState();
    }
  }

  private async refreshPermissionState() {
    if (window.EuroCloudVoice?.hasMicPermission()) {
      this.micState = 'granted';
      return;
    }
    try {
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        const res = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        const queried = res.state as MicPermissionState;
        if (this.micState !== 'denied' || queried === 'granted') {
          this.micState = queried;
        }
        res.onchange = () => {
          this.zone.run(() => {
            this.micState = res.state as MicPermissionState;
            this.emitState();
          });
        };
      }
    } catch {}
  }

  private handleMicError(err: any) {
    const name = String(err?.name || '');
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      this.micState = 'denied';
      this.showDeniedInstructions();
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      this.micState = 'unavailable';
      this.emitNotice('No microphone was found on this device. You can type your question below.', 'error');
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      this.emitNotice('Microphone is currently busy in another app or browser tab.', 'error');
    } else {
      this.emitNotice('Could not access the microphone. Please check permissions or type below.', 'error');
    }
    this.emitState();
  }

  private showDeniedInstructions() {
    const msg = this.canOpenAndroidSettings
      ? 'Microphone permission is blocked. Tap "Open Settings" → Permissions → Microphone → Allow.'
      : 'Microphone permission is blocked. Open your browser site settings (lock/info icon next to the URL) and set Microphone to Allow, then reload.';
    this.emitNotice(msg, 'error');
    this.emitState();
  }

  private releaseMicStream() {
    if (this.activeMicStream) {
      try { this.activeMicStream.getTracks().forEach((t) => t.stop()); } catch {}
      this.activeMicStream = null;
    }
  }

  private finishSpeaking() {
    this.usingNativeTts = false;
    this.speakingId = null;
    this.callbacks.onSpeakDone?.();
    this.emitState();
  }

  private emitNotice(msg: string, tone: 'info' | 'error') {
    this.callbacks.onNotice?.(msg, tone);
  }

  private emitState() {
    this.callbacks.onStateChange?.();
  }
}
