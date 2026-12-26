import { APP_CONFIG } from '@/lib/constants';
/** Only local app destinations may survive an authentication round trip. */
export function safeAuthNext(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/map';
  try {
    const url = new URL(value, APP_CONFIG.url);
    // Dot segments are resolved here: '/.//evil.com' becomes '//evil.com', a protocol-relative URL.
    if (url.origin !== APP_CONFIG.url || url.pathname.startsWith('//') || url.pathname.startsWith('/auth/') || url.pathname.startsWith('/api/')) return '/map';
    return url.pathname + url.search + url.hash;
  } catch { return '/map'; }
}
export function requestSignIn() {
  window.dispatchEvent(new Event('chrispy:sign-in'));
}
export function authReturnUrl(next?: string): string {
  const target = safeAuthNext(next ?? window.location.pathname + window.location.search + window.location.hash);
  return `${window.location.origin}/auth/callback?flow=email&next=${encodeURIComponent(target)}`;
}
