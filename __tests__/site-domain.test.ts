import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TIPI_SPOT } from '@/lib/constants';
import { SPOT_PAGES, spotPageFor } from '@/lib/spot-pages';
import site from '@/lib/site.json';
import nextConfig from '@/next.config.js';
import { cityHeading, inCity, pageDescription, pageTitle, spotTitle } from '@/lib/seo';

describe('un solo dominio', () => {
  it('llms.txt usa il dominio di lib/site.json', () => {
    const urls = readFileSync('public/llms.txt', 'utf8').match(/https:\/\/[^/)\s]+/g) ?? [];
    expect(urls.length).toBeGreaterThan(0);
    expect(new Set(urls)).toEqual(new Set([site.url]));
  });
  it('non reindirizza mai il dominio attivo su se stesso', async () => {
    expect(site.url).not.toMatch(/\/$/);
    expect(site.previousUrls).not.toContain(site.url);
    expect(await nextConfig.redirects()).toHaveLength(site.previousUrls.length);
  });
  it('il vecchio indirizzo porta al nuovo, tranne API, email inviate e login', async () => {
    const [redirect] = await nextConfig.redirects();
    expect(redirect.has).toEqual([{ type: 'host', value: 'maps.chrispybmx.com' }]);
    expect(redirect.destination).toBe('https://lokalsmaps.com/:path');
    expect(redirect.permanent).toBe(false);
  });
});

describe('titoli e descrizioni per la ricerca', () => {
  it('toglie la firma solo quando il titolo verrebbe tagliato', () => {
    expect(pageTitle('Spot BMX e skate a Roma')).toBe('Spot BMX e skate a Roma');
    expect(pageTitle('x'.repeat(55))).toEqual({ absolute: 'x'.repeat(55) });
  });
  it('completa le descrizioni corte e accorcia le lunghe', () => {
    expect(pageDescription(null, 'Generica.')).toBe('Generica.');
    expect(pageDescription('Spot a Silandro', 'Rail, spot Street.')).toBe('Spot a Silandro. Rail, spot Street.');
    const long = pageDescription('parola '.repeat(60), 'x');
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long.endsWith('parola…')).toBe(true);
  });
  it('promette uno skatepark solo se esiste', () => {
    expect(cityHeading('Roma', [{ type: 'street' }])).toBe('Spot BMX e skate a Roma');
    expect(cityHeading('Aosta', [{ type: 'park' }])).toBe('Skatepark e spot BMX ad Aosta');
    expect(inCity('Napoli')).toBe('a Napoli');
  });
  it('usa le parole cercate senza ripeterle', () => {
    expect(spotTitle('Moruzzi skatepark', 'park', 'Pavia')).toBe('Moruzzi skatepark a Pavia');
    expect(spotTitle('Gulliver', 'park', 'Aosta')).toBe('Gulliver · Skatepark ad Aosta');
    expect(spotTitle('Scalinata', 'street', '')).toBe('Scalinata · Spot Street');
  });
  it('ogni tipo di spot sta in una sola pagina elenco', () => {
    const types = SPOT_PAGES.flatMap(item => [...item.types]);
    expect([...types].sort()).toEqual(Object.keys(TIPI_SPOT).sort());
    expect(spotPageFor('bowl')?.slug).toBe('skatepark');
  });
});
