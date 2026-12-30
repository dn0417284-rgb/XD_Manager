import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Router, type CanActivateFn, type ActivatedRouteSnapshot, type RouterStateSnapshot } from '@angular/router';
import { catchError, finalize, firstValueFrom, map, Observable, of, shareReplay, switchMap, tap, throwError } from 'rxjs';

export type AppRole = 'ADMIN' | 'OWNER' | 'WAREHOUSE' | 'CUSTOMER';
export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  avatar?: string | null;
  roles: AppRole[];
  mustChangePassword: boolean;
  hasPassword: boolean;
  isActive?: boolean;
}
interface AuthPayload { accessToken: string; user: AuthUser; expiresIn: number }
interface ApiEnvelope<T> { data: T }
export type OtpPurpose = 'REGISTER' | 'LOGIN' | 'CHANGE_PASSWORD';
export interface OtpDelivery {
  email: string;
  purpose: OtpPurpose;
  expiresInSeconds: number;
  delivery: 'EMAIL';
}

@Injectable({ providedIn: 'root' })
export class AuthState {
  private readonly http = inject(HttpClient);
  readonly user = signal<AuthUser | null>(null);
  readonly accessToken = signal<string | null>(null);
  private refreshRequest?: Observable<boolean>;

  restore(): Promise<void> {
    return firstValueFrom(this.refreshToken().pipe(map(() => undefined)));
  }

  login(email: string, password: string, otp?: string) {
    return this.http.post<ApiEnvelope<AuthPayload>>('/api/v1/auth/login', { email, password, ...(otp ? { otp } : {}) }, { withCredentials: true })
      .pipe(tap((response) => this.accept(response.data)));
  }

  register(email: string, password: string, displayName: string, otp: string, proof: string) {
    return this.http.post<ApiEnvelope<AuthPayload>>('/api/v1/auth/register', { email, password, displayName, otp, proof }, { withCredentials: true })
      .pipe(tap((response) => this.accept(response.data)));
  }

  sendOtp(email: string, purpose: OtpPurpose) {
    return this.http.post<ApiEnvelope<OtpDelivery>>('/api/v1/auth/otp/send', { email, purpose });
  }

  // Xác thực mã OTP độc lập (không đăng nhập) để kiểm tra mã trước khi gửi.
  verifyOtp(email: string, purpose: OtpPurpose, code: string) {
    return this.http.post<ApiEnvelope<{ verified: boolean; proof?: string }>>('/api/v1/auth/otp/verify', { email, purpose, code });
  }

  loginWithGoogle(input: { idToken: string; otp?: string }) {
    type GoogleResult = AuthPayload | { requiresOtp: true; email: string };
    return this.http.post<ApiEnvelope<GoogleResult>>('/api/v1/auth/google', input, { withCredentials: true })
      .pipe(tap(({ data }) => {
        if (!('requiresOtp' in data)) this.accept(data);
      }));
  }

  changePassword(currentPassword: string | undefined, newPassword: string) {
    return this.http.post<ApiEnvelope<{ success: true; accessToken: string; hasPassword: true }>>(
      '/api/v1/auth/change-password', { currentPassword, newPassword }
    ).pipe(tap(({ data }) => {
      this.accessToken.set(data.accessToken);
      this.user.update(user => user ? { ...user, hasPassword: data.hasPassword, mustChangePassword: false } : user);
    }));
  }

  logout() {
    const token = this.accessToken();
    const request = token
      ? this.http.post<ApiEnvelope<{ success: boolean }>>('/api/v1/auth/logout', {}, { withCredentials: true })
      : of({ data: { success: true } });
    return request.pipe(catchError(() => of({ data: { success: true } })), finalize(() => this.clear()));
  }

  refreshToken(): Observable<boolean> {
    if (!this.refreshRequest) {
      this.refreshRequest = this.http.post<ApiEnvelope<AuthPayload>>('/api/v1/auth/refresh', {}, { withCredentials: true }).pipe(
        tap((response) => this.accept(response.data)),
        map(() => true),
        catchError(() => { this.clear(); return of(false); }),
        finalize(() => { this.refreshRequest = undefined; }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.refreshRequest;
  }

  clear() { this.accessToken.set(null); this.user.set(null); }

  hasRole(...roles: AppRole[]) { return this.user()?.roles.some((role) => roles.includes(role)) ?? false; }

  private accept(payload: AuthPayload) {
    if (!payload?.accessToken || !payload.user?.id) throw new Error('Authentication response is incomplete.');
    this.accessToken.set(payload.accessToken);
    this.user.set(payload.user);
  }
}

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthState);
  const router = inject(Router);
  const isAuthBootstrap = /\/api\/v1\/auth\/(login|register|refresh|google|otp\/send|otp\/verify)$/.test(request.url);
  const token = auth.accessToken();
  const authorized = !isAuthBootstrap && token && request.url.startsWith('/api')
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : request;
  return next(authorized).pipe(catchError((error: unknown) => {
    if (!(error instanceof HttpErrorResponse) || error.status !== 401 || isAuthBootstrap || !token) return throwError(() => error);
    return auth.refreshToken().pipe(
      switchMap((refreshed) => {
        const newToken = auth.accessToken();
        if (!refreshed || !newToken) {
          void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
          return throwError(() => error);
        }
        return next(request.clone({ setHeaders: { Authorization: `Bearer ${newToken}` } })).pipe(catchError((retryError: unknown) => {
          if (retryError instanceof HttpErrorResponse && retryError.status === 401) {
            auth.clear();
            void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
          }
          return throwError(() => retryError);
        }));
      }),
    );
  }));
};

export const authGuard: CanActivateFn = (route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => {
  const auth = inject(AuthState); const router = inject(Router);
  const user = auth.user();
  if (!user) return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  if (user.mustChangePassword && route.routeConfig?.path !== 'change-password') return router.createUrlTree(['/change-password']);
  return true;
};

export const roleGuard: CanActivateFn = (route) => {
  const auth = inject(AuthState); const router = inject(Router);
  const required = route.data['roles'] as AppRole[] | undefined;
  return auth.user() && (!required || required.some((role) => auth.hasRole(role))) ? true : router.createUrlTree(['/']);
};

export const adminPortalGuard: CanActivateFn = () => {
  const auth = inject(AuthState); const router = inject(Router);
  const user = auth.user();
  const isStaff = !!user && !user.roles.includes('CUSTOMER') && user.roles.some((role) => ['ADMIN', 'OWNER', 'WAREHOUSE'].includes(role));
  if (isStaff) return true;
  if (user) auth.clear();
  return router.createUrlTree(['/login'], { queryParams: { accessDenied: 'true' } });
};


export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const payload = error.error as { error?: { message?: unknown }; message?: unknown } | null;
    const message = payload?.error?.message ?? payload?.message;
    if (typeof message === 'string' && message.trim()) return message;
    if (error.status === 0) return 'Không kết nối được API Gateway. Hãy kiểm tra dịch vụ rồi thử lại.';
  }
  return fallback;
}
