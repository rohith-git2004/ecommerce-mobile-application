import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { apiUrl } from './config';
import { AiService } from '../services/ai.service';
import { ApiCache } from '../services/api-cache';

export interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  role: string;
}

const TOKEN_KEY = 'ec_admin_token';
const USER_KEY = 'ec_admin_user';

@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  token = localStorage.getItem(TOKEN_KEY) || '';
  admin: AdminUser | null = this.readSavedUser();

  constructor(private http: HttpClient, private router: Router, private ai: AiService, private cache: ApiCache) {}

  get loggedIn(): boolean {
    return !!this.token;
  }

  private readSavedUser(): AdminUser | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  login(email: string, password: string) {
    return this.http.post<{ token: string; admin: AdminUser }>(apiUrl('/api/admin/login'), { email, password }).pipe(
      tap((res) => {
        this.token = res.token;
        this.admin = res.admin;
        localStorage.setItem(TOKEN_KEY, res.token);
        localStorage.setItem(USER_KEY, JSON.stringify(res.admin));
      }),
    );
  }

  loadProfile() {
    return this.http.get<AdminUser>(apiUrl('/api/admin/profile')).pipe(
      tap((u) => {
        this.admin = u;
        localStorage.setItem(USER_KEY, JSON.stringify(u));
      }),
    );
  }

  logout(callApi = true) {
    if (callApi && this.token) {
      this.http.post(apiUrl('/api/admin/logout'), {}).subscribe({ error: () => {} });
    }
    this.token = '';
    this.admin = null;
    this.ai.clear();
    this.cache.clear();
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.router.navigateByUrl('/admin/login');
  }
}
