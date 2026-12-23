import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, retry, throwError, timer } from 'rxjs';
import { apiUrl } from '../core/config';

export interface AiKpi {
  label: string;
  value: string;
  trend?: string;
  tone?: 'ok' | 'warn' | 'bad' | 'info';
}

export interface AiTable {
  title?: string;
  columns: string[];
  rows: (string | number)[][];
}

export interface AiChart {
  type: 'bar' | 'hbar' | 'line' | 'doughnut' | 'pie';
  title: string;
  labels: string[];
  series: number[][];
  names: string[];
}

export interface AiResponse {
  answer: string;
  speechText: string;
  intent: string;
  kpis?: AiKpi[];
  table?: AiTable;
  chart?: AiChart;
  followUps?: string[];
  asOf?: string;
}

export interface AiSuggestions {
  prompts: string[];
  dataReady: boolean;
  asOf?: string;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  viaVoice?: boolean;
  data?: AiResponse;
  error?: string;
  at: Date;
}

@Injectable({ providedIn: 'root' })
export class AiService {
  messages: ChatMessage[] = [];
  private seq = 1;

  constructor(private http: HttpClient) {}

  nextId() {
    return this.seq++;
  }

  suggestions(): Observable<AiSuggestions> {
    return this.http.get<AiSuggestions>(apiUrl('/api/ai/suggestions'));
  }

  ask(question: string): Observable<AiResponse> {
    return this.http.post<AiResponse>(apiUrl('/api/ai/ask'), { question }).pipe(
      retry({ delay: (e) => (e?.status === 503 ? timer(2500) : throwError(() => e)) }),
    );
  }

  clear() {
    this.messages = [];
  }
}
