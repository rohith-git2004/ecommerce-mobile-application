import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, finalize, retry, share, tap, throwError, timer } from 'rxjs';
import { apiUrl } from '../core/config';

const PREFIX = 'ec_cache:';
const FRESH_MS = 30_000; // an answer younger than this is used as it is, no new request

interface Entry { v: any; t: number; }

// The one place that talks to the server for data. It remembers every answer (in memory and
// on the phone), so a screen shows the LAST answer instantly and then quietly updates it.
//   load() gives:  1) the remembered answer at once (if any)   2) the fresh one, only if it changed
@Injectable({ providedIn: 'root' })
export class ApiCache {
  private mem = new Map<string, Entry>();
  private busy = new Map<string, Observable<any>>();

  constructor(private http: HttpClient) {}

  // body given = POST, no body = GET.  force = skip the "young enough" shortcut and ask the server to recount.
  load<T>(path: string, body?: any, force = false): Observable<T> {
    const key = path + (body === undefined ? '' : JSON.stringify(body));
    return new Observable<T>((sub) => {
      const old = this.peek(key);
      if (old) sub.next(old.v);
      if (old && !force && Date.now() - old.t < FRESH_MS) { sub.complete(); return; }

      const url = force ? path + (path.includes('?') ? '&' : '?') + 'fresh=1' : path;
      const s = this.fetch<T>(key, url, body).subscribe({
        next: (v) => { if (!old || JSON.stringify(v) !== JSON.stringify(old.v)) sub.next(v); },
        error: (e) => (old ? sub.complete() : sub.error(e)), // keep showing the old answer if the update fails
        complete: () => sub.complete(),
      });
      return () => s.unsubscribe();
    });
  }

  // Start loading in the background so the answer is ready before the screen asks for it
  prefetch(path: string, body?: any) {
    this.load(path, body).subscribe({ error: () => {} });
  }

  // On logout
  clear() {
    this.mem.clear();
    this.busy.clear();
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PREFIX)) localStorage.removeItem(k);
      }
    } catch {}
  }

  // The same request asked twice at the same time is sent once. It also keeps running if the
  // screen leaves, so the answer still lands in the cache.
  private fetch<T>(key: string, url: string, body?: any): Observable<T> {
    const id = url + (body === undefined ? '' : JSON.stringify(body));
    let r = this.busy.get(id);
    if (!r) {
      const req = body === undefined ? this.http.get<T>(apiUrl(url)) : this.http.post<T>(apiUrl(url), body);
      r = req.pipe(
        // 503 = the server is still preparing its data (first start only): wait and ask again
        retry({ delay: (e) => (e?.status === 503 ? timer(3000) : throwError(() => e)) }),
        tap((v) => this.store(key, v)),
        finalize(() => this.busy.delete(id)),
        share({ resetOnRefCountZero: false }),
      );
      this.busy.set(id, r);
    }
    return r;
  }

  private peek(key: string): Entry | undefined {
    let e = this.mem.get(key);
    if (!e) {
      try {
        const raw = localStorage.getItem(PREFIX + key);
        if (raw) { e = JSON.parse(raw) as Entry; this.mem.set(key, e); }
      } catch {}
    }
    return e;
  }

  private store(key: string, v: any) {
    const e: Entry = { v, t: Date.now() };
    this.mem.set(key, e);
    try { localStorage.setItem(PREFIX + key, JSON.stringify(e)); } catch {}
  }
}
