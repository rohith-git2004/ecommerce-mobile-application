import { Capacitor } from '@capacitor/core';

// AWS (LIVE / VERCEL)
export const SERVER_URL = 'https://fmob.api.euroclouderp.com';

// Localhost (DEVELOPMENT)
// Uncomment this line and comment the AWS line when running locally.
// export const SERVER_URL = 'http://localhost:3000';

export function apiUrl(path: string): string {
  const url = `${SERVER_URL}${path.startsWith('/') ? path : '/' + path}`;

  if (Capacitor.isNativePlatform()) return url;
  if (location.port === '4200') return url;

  // Production web: send requests directly to AWS
  return url;
}

export function mediaUrl(path?: string | null): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return apiUrl(path);
}