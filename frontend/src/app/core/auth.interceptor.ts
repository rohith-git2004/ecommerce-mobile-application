import { inject } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { AdminAuthService } from './admin-auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const adminAuth = inject(AdminAuthService);
  const isAdminApi = req.url.includes('/api/admin') || (adminAuth.loggedIn && (req.url.includes('/api/data') || req.url.includes('/api/ai')));
  if (isAdminApi) {
    const r = adminAuth.token ? req.clone({ setHeaders: { Authorization: 'Bearer ' + adminAuth.token } }) : req;
    return next(r).pipe(
      catchError((e) => {
        if (e.status === 401 && !req.url.includes('/api/admin/login')) adminAuth.logout(false);
        return throwError(() => e);
      }),
    );
  }

  const auth = inject(AuthService);
  const r = auth.token ? req.clone({ setHeaders: { Authorization: 'Bearer ' + auth.token } }) : req;
  return next(r).pipe(
    catchError((e) => {
      if (e.status === 401 && !req.url.includes('/auth/login')) auth.logout();
      return throwError(() => e);
    }),
  );
};
