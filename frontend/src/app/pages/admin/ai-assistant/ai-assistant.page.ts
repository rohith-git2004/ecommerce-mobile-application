import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AiService, ChatMessage } from '../../../services/ai.service';
import { VoiceService } from '../../../services/voice.service';
import { AiInlineChartComponent } from './ai-inline-chart.component';

const DEFAULT_PROMPTS = [
  'What are our total sales this month?',
  'Which customers have overdue payments?',
  'Show me our current stock position.',
  'Which suppliers do we need to pay this week?',
  'How is our business performing compared to last month?',
];

@Component({
  selector: 'app-ai-assistant',
  standalone: true,
  imports: [FormsModule, AiInlineChartComponent],
  templateUrl: './ai-assistant.page.html',
  styleUrl: './ai-assistant.page.css',
})
export class AiAssistantPage implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('feed') feed?: ElementRef<HTMLDivElement>;
  @ViewChild('chatShell') chatShell?: ElementRef<HTMLDivElement>;
  @ViewChild('draftInput') draftInput?: ElementRef<HTMLInputElement>;

  starterPrompts = [...DEFAULT_PROMPTS];
  draft = '';
  busy = false;
  autoSpeak = false;
  voiceNotice = '';
  voiceNoticeTone: 'info' | 'error' = 'info';
  shellHeight = 'calc(100dvh - 172px)';

  private sub?: Subscription;
  private sugSub?: Subscription;
  private vvHandler = () => this.updateShellHeight();

  constructor(
    public ai: AiService,
    public voice: VoiceService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.updateShellHeight();
    window.addEventListener('resize', this.vvHandler);
    window.visualViewport?.addEventListener('resize', this.vvHandler);
    window.visualViewport?.addEventListener('scroll', this.vvHandler);

    this.voice.attach({
      onInterim: (text) => {
        this.draft = text;
        this.cdr.markForCheck();
      },
      onFinal: (spoken) => {
        this.draft = '';
        this.send(spoken, true);
      },
      onNotice: (message, tone = 'info') => {
        this.voiceNotice = message;
        this.voiceNoticeTone = tone;
        this.cdr.markForCheck();
      },
      onStateChange: () => this.cdr.markForCheck(),
    });

    this.sugSub = this.ai.suggestions().subscribe({
      next: (s) => {
        if (s?.prompts?.length) this.starterPrompts = s.prompts;
      },
      error: () => {},
    });
  }

  ngAfterViewInit() {
    setTimeout(() => this.updateShellHeight(), 0);
  }

  canSpeakMessage(m: ChatMessage): boolean {
    return !!(m.data?.speechText || (!m.error && m.text));
  }

  onInputFocus() {
    this.updateShellHeight();
    setTimeout(() => {
      this.draftInput?.nativeElement?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      this.scrollBottom();
    }, 220);
  }

  submitText() {
    const q = this.draft.trim();
    if (!q || this.busy) return;
    this.draft = '';
    this.send(q, false);
  }

  send(question: string, viaVoice = false) {
    const q = question.trim();
    if (!q || this.busy) return;
    this.voice.stopSpeaking();
    this.voice.stopListening(true);
    this.voiceNotice = '';
    this.voiceNoticeTone = 'info';

    this.ai.messages.push({ id: this.ai.nextId(), role: 'user', text: q, viaVoice, at: new Date() });
    this.busy = true;
    this.scrollBottom();

    this.sub?.unsubscribe();
    this.sub = this.ai.ask(q).subscribe({
      next: (res) => {
        this.busy = false;
        const botMsg: ChatMessage = {
          id: this.ai.nextId(),
          role: 'assistant',
          text: res.answer,
          data: res,
          at: new Date(),
        };
        this.ai.messages.push(botMsg);
        this.scrollBottom();
        if (viaVoice || this.autoSpeak) {
          this.voice.speak(botMsg.id, botMsg.data?.speechText || botMsg.text);
        }
      },
      error: (e) => {
        this.busy = false;
        const msg = e.status === 0
          ? 'Cannot reach the ERP server. Please check your connection.'
          : e.error?.message || 'Could not process your question right now.';
        this.ai.messages.push({
          id: this.ai.nextId(),
          role: 'assistant',
          text: msg,
          error: msg,
          at: new Date(),
        });
        this.scrollBottom();
      },
    });
  }

  toggleVoice() {
    if (this.busy) return;
    this.voice.toggleListening();
  }

  dismissVoiceNotice() {
    this.voiceNotice = '';
    this.voiceNoticeTone = 'info';
  }

  toggleAutoSpeak() {
    this.autoSpeak = !this.autoSpeak;
    if (!this.autoSpeak) this.voice.stopSpeaking();
  }

  toggleSpeak(m: ChatMessage) {
    if (this.voice.speakingId === m.id) {
      this.voice.stopSpeaking();
    } else {
      this.voice.speak(m.id, m.data?.speechText || m.text);
    }
  }

  clearChat() {
    this.voice.stopSpeaking();
    this.voice.stopListening(true);
    this.draft = '';
    this.voiceNotice = '';
    this.ai.clear();
  }

  private updateShellHeight() {
    const vvH = window.visualViewport?.height || window.innerHeight;
    const shellTop = this.chatShell?.nativeElement?.getBoundingClientRect().top || 0;
    const topUsed = shellTop > 0 ? shellTop : 172;
    const avail = Math.max(160, Math.floor(vvH - topUsed - 10));
    this.shellHeight = `${avail}px`;
  }

  private scrollBottom() {
    setTimeout(() => {
      const el = this.feed?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 30);
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
    this.sugSub?.unsubscribe();
    window.removeEventListener('resize', this.vvHandler);
    window.visualViewport?.removeEventListener('resize', this.vvHandler);
    window.visualViewport?.removeEventListener('scroll', this.vvHandler);
    this.voice.detach();
  }
}
