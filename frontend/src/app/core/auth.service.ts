import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { apiUrl } from './config';
import { ApiCache } from '../services/api-cache';

export interface User { id: number; email: string; fullName: string; phone?: string; }

export interface DeliveryAddress {
  addressId?: number;
  addressType?: string;
  recipientName: string;
  phone?: string;
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postalCode?: string;
  country?: string;
  isDefault?: boolean;
}

const read = (k: string) => localStorage.getItem(k) || sessionStorage.getItem(k) || '';

function savedUser(): User | null {
  try { return JSON.parse(read('ec_user')) || null; } catch { return null; }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  token = read('ec_token');
  user: User | null = savedUser();

  constructor(
    private http: HttpClient,
    private router: Router,
    private cache: ApiCache,
  ) {}

  get loggedIn() { return !!this.token; }

  private saveSession(r: { token: string; user: User }, keep = true) {
    this.token = r.token;
    this.user = r.user;
    const store = keep ? localStorage : sessionStorage;
    store.setItem('ec_token', r.token);
    store.setItem('ec_user', JSON.stringify(r.user));
  }

  login(email: string, password: string, keep: boolean) {
    return this.http.post<{ token: string; user: User }>(apiUrl('/api/auth/login'), { email, password }).pipe(
      tap((r) => this.saveSession(r, keep)),
    );
  }

  register(body: { fullName: string; email: string; password: string; confirmPassword: string }) {
    return this.http.post<{ token: string; user: User }>(apiUrl('/api/auth/register'), body).pipe(
      tap((r) => this.saveSession(r, true)),
    );
  }

  loadUser() { return this.http.get<User>(apiUrl('/api/auth/me')).pipe(tap((u) => (this.user = u))); }

  updateProfile(body: { fullName: string; email: string; phone?: string; newPassword?: string; confirmPassword?: string }) {
    return this.http.put<{ user: User; message: string }>(apiUrl('/api/auth/profile'), body).pipe(
      tap((r) => {
        this.user = r.user;
        for (const s of [localStorage, sessionStorage]) {
          if (s.getItem('ec_token')) s.setItem('ec_user', JSON.stringify(r.user));
        }
      }),
    );
  }

  getAddresses() {
    return this.http.get<DeliveryAddress[]>(apiUrl('/api/auth/addresses'));
  }

  addAddress(body: DeliveryAddress) {
    return this.http.post<{ address: DeliveryAddress; message: string }>(apiUrl('/api/auth/addresses'), body);
  }

  setDefaultAddress(id: number) {
    return this.http.put<{ message: string }>(apiUrl(`/api/auth/addresses/${id}/default`), {});
  }

  deleteAddress(id: number) {
    return this.http.delete<{ message: string }>(apiUrl(`/api/auth/addresses/${id}`));
  }

  logout() {
    this.token = '';
    this.user = null;
    this.cache.clear();
    for (const s of [localStorage, sessionStorage]) { s.removeItem('ec_token'); s.removeItem('ec_user'); }
    this.router.navigateByUrl('/login');
  }
}
