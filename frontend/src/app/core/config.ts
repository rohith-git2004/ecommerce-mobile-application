import { Capacitor } from '@capacitor/core';
// AWS (live)
// export const SERVER_URL = 'http://fmob.api.euroclouderp.com:8081';

// Localhost (development)
export const SERVER_URL = 'http://localhost:3000';

export function apiUrl(path: string): string {
  const url = `${SERVER_URL}${path.startsWith('/') ? path : '/' + path}`;

  if (Capacitor.isNativePlatform()) return url;
  if (location.port === '4200') return url;
  return path;
}

export function mediaUrl(path?: string | null): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return apiUrl(path);
}