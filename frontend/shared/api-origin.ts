import type { HttpInterceptorFn } from '@angular/common/http';

declare global {
  interface Window {
    __XD_API_BASE_URL__?: string;
    __XD_SOCKET_URL__?: string;
  }
}

function apiOrigin() {
  return window.__XD_API_BASE_URL__?.trim().replace(/\/+$/, '') ?? '';
}

export function chatUrl() {
  return (apiOrigin() || window.__XD_SOCKET_URL__ || '') + '/chat';
}

export const apiOriginInterceptor: HttpInterceptorFn = (request, next) => {
  const origin = apiOrigin();
  return next(origin && request.url.startsWith('/api/')
    ? request.clone({ url: origin + request.url })
    : request);
};
