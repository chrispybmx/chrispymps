import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('Content-Security-Policy delle pagine', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  async function csp() {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://progetto.supabase.co');
    const { middleware } = await import('../middleware');
    const response = await middleware(new NextRequest('https://example.test/map'));
    const header = response.headers.get('content-security-policy') ?? '';
    return Object.fromEntries(header.split('; ').map(part => [part.split(' ')[0], part]));
  }

  it('i dati vanno solo al nostro progetto Supabase', async () => {
    expect((await csp())['connect-src']).toBe("connect-src 'self' https://progetto.supabase.co wss://progetto.supabase.co");
  });

  it('nessuno puo mettere il sito in un riquadro', async () => {
    expect((await csp())['frame-ancestors']).toBe("frame-ancestors 'none'");
  });

  it('una pagina precaricata dal browser ha comunque la policy', async () => {
    const { config } = await import('../middleware');
    const pages = config.matcher[0] as { missing: { key: string }[] };
    expect(pages.missing.map(rule => rule.key)).toEqual(['next-router-prefetch']);
  });
});

describe('dati pubblici', () => {
  it('il feed attivita non dice chi sta girando dove in questo momento', () => {
    expect(read('app/api/activity-feed/route.ts')).not.toMatch(/from\('(rider_)?sessions'\)/);
  });

  it.each(['comments/[slug]', 'profile', 'news', 'users', 'events/jamroma/presence', 'events/jamroma/rsvp', 'notifications', 'spots/by-ids'])(
    '%s non rimanda al visitatore gli errori interni del database', route => {
      expect(read(`app/api/${route}/route.ts`)).not.toMatch(/error: \w*[eE]rr\w*\.message/);
    });
});
