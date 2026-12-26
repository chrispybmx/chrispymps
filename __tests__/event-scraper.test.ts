import { describe, expect, it, vi } from 'vitest';
import { collectEvents, type KnownEvent } from '@/lib/event-scraper/collect';
import { countryCode } from '@/lib/event-scraper/countries';
import { buildDigest } from '@/lib/event-scraper/digest';
import { discipline, mergeEvents, movedEvent, sameEvent } from '@/lib/event-scraper/merge';
import { findPlace } from '@/lib/event-scraper/place';
import { ITALIAN_FEEDS, parseBackyard, parseBmxseries, parseDateRange, parseFatbmx, parseFreedombmx, parseItalianNews, parseUci, SOURCES, type ScrapedEvent } from '@/lib/event-scraper/sources';

const ev = (over: Partial<ScrapedEvent> = {}): ScrapedEvent => ({
  title: 'NoFate Street Jam #2', start: '2027-04-10', end: null, city: 'Marseille', venue: null, countryCode: 'FR',
  sourceUrl: 'https://www.fatbmx.com/calendar', source: 'fatbmx', ...over,
});

// Ritagli delle pagine vere del 26/12/2026.
const UCI = JSON.stringify({ items: [{ items: [
  { items: [{ name: 'Ride The Dragon', venue: 'Banga Ramp Park', country: 'LTU', dates: '19 Mar - 21 Mar 2027', detailsLink: { url: '/competition-details/2027/BFR/1' } }] },
  { items: [{ name: 'Ride The Dragon', venue: 'Banga Ramp Park', country: 'LTU', dates: '19 Mar - 21 Mar 2027', detailsLink: { url: '/competition-details/2027/BFR/1' } }] },
  { items: [{ name: 'African Continental Championships - Park & Flatland', venue: 'TBC', country: '---', dates: '21 Nov 2027' }] },
] }] });
const FATBMX = `<p>9 January 2027, Protect ya Flow Jam, The Promise, Heerlen, Netherlands. <strong>FREESTYLE</strong></p>
<p>16 January 2027, One Love BMX Flatland Jam. RIP Mutt. Newport Beach, CA. USA. <strong>FREESTYLE</strong></p>
<p>24 January 2027, BMX Indoor de Tours, Parc des Expositions, Tours, France. <strong>RACE</strong></p>
<p>19-21 March 2027, Ride The Dragon, Banga Ramp Park, Vilnius, Lithuania. <strong>FREESTYLE</strong></p>`;
const FREEDOM = `<script type="application/ld+json">${JSON.stringify([
  { '@type': 'Event', name: 'Protect Ya Flow Jam in Heerlen (NED)', url: 'https://freedombmx.de/kalender-termin/x/', startDate: '2027-01-09T00:00:00+01:00', endDate: '2027-01-09T23:59:59+01:00', location: { name: 'The Promise Skatepark', address: { addressLocality: 'Heerlen', addressCountry: 'Niederlande' } } },
  { '@type': 'Event', name: 'Suisse BMX Flatland Jam in Hinwil (CH)', url: 'https://evil.example/', startDate: '2027-01-23T00:00:00+01:00' },
])}</script>`;
const SERIES = '<span>Bern — 13–15 August 2027</span><span>●</span><span>Bern — 13–15 August 2027</span><div>Bern</div><div>Switzerland</div>';
const BACKYARD = `<p><strong>28th February 2026 - Hard Dad BMX Jam 2026</strong>. Junction 4 Skatepark, Darwen, England BB3 0AJ.</p>
<p><strong>16th August 2025 - Eaton Jam 2025 - CANCELLED.</strong></p>`;

describe('scraper eventi: lettura delle fonti', () => {
  it('legge i formati di data delle fonti', () => {
    expect(parseDateRange('13-14 February 2027')).toEqual({ start: '2027-02-13', end: '2027-02-14' });
    expect(parseDateRange('30 Jul - 01 Aug 2027')).toEqual({ start: '2027-07-30', end: '2027-08-01' });
    expect(parseDateRange('30 December - 2 January 2027')).toEqual({ start: '2026-12-30', end: '2027-01-02' });
    expect(parseDateRange('2nd - 3rd May 2026')).toEqual({ start: '2026-05-02', end: '2026-05-03' });
    expect(parseDateRange('31 February 2027')).toBeNull();
    expect(parseDateRange('TBC')).toBeNull();
  });
  it('UCI: un evento di tre giorni compare una volta sola, e TBC non e un luogo', () => {
    const events = parseUci(UCI);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ start: '2027-03-19', end: '2027-03-21', countryCode: 'LT', sourceUrl: 'https://www.uci.org/competition-details/2027/BFR/1' });
    expect(events[1]).toMatchObject({ venue: null, countryCode: null });
  });
  it('FATBMX: solo freestyle, niente race', () => {
    const events = parseFatbmx(FATBMX);
    expect(events.map((e) => e.title)).toEqual(['Protect ya Flow Jam', 'One Love BMX Flatland Jam', 'Ride The Dragon']);
    expect(events[1]).toMatchObject({ city: 'Newport Beach', countryCode: 'US' });
  });
  it('freedombmx: citta e paese anche senza scheda del luogo, link solo del loro sito', () => {
    const events = parseFreedombmx(FREEDOM);
    expect(events[0]).toMatchObject({ title: 'Protect Ya Flow Jam', city: 'Heerlen', countryCode: 'NL', end: null });
    expect(events[1]).toMatchObject({ city: 'Hinwil', countryCode: 'CH', sourceUrl: 'https://freedombmx.de/bmx-termine' });
  });
  it('European Series e Backyard', () => {
    expect(parseBmxseries(SERIES)).toEqual([expect.objectContaining({ city: 'Bern', countryCode: 'CH', start: '2027-08-13', end: '2027-08-15' })]);
    expect(parseBackyard(BACKYARD)).toEqual([expect.objectContaining({ title: 'Hard Dad BMX Jam 2026', countryCode: 'GB' })]);
  });
  it('Italia: solo notizie recenti che parlano di eventi', () => {
    const host = ITALIAN_FEEDS[0];
    const post = (date: string, title: string, link = `https://${host}/x`) => ({ date, link, title: { rendered: title } });
    const body = JSON.stringify([
      post('2027-01-05T10:00:00', 'Carnival Jam &#8211; BMX'), post('2026-12-01T10:00:00', 'BMX contest'),
      post('2027-01-05T10:00:00', 'Cofanetti corsi'), post('2027-01-05T10:00:00', 'BMX jam', 'https://evil.example/'),
    ]);
    expect(parseItalianNews(body, host, '2027-01-01').map((n) => n.title)).toEqual(['Carnival Jam – BMX']);
  });
  it('riconosce i paesi in sigla, inglese e tedesco', () => {
    expect(['GER', 'Germany', 'Deutschland', 'UK', 'Türkiye', '---'].map(countryCode)).toEqual(['DE', 'DE', 'DE', 'GB', 'TR', null]);
  });
});

describe('scraper eventi: doppioni e spostamenti', () => {
  it('fonde lo stesso evento da fonti diverse e riempie i vuoti', () => {
    const merged = mergeEvents([
      ev({ title: 'Ride The Dragon', start: '2027-03-19', end: '2027-03-21', city: null, countryCode: 'LT', source: 'uci' }),
      ev({ title: 'Ride The Dragon', start: '2027-03-19', end: '2027-03-21', city: 'Vilnius', countryCode: 'LT' }),
    ]);
    expect(merged).toEqual([expect.objectContaining({ source: 'uci', city: 'Vilnius' })]);
  });
  it('tiene separati eventi diversi nello stesso weekend', () => {
    expect(sameEvent(ev({ title: 'Volta BMX Jam Vol. 5', countryCode: 'DE' }), ev({ title: 'BMX Freestyle European Series – Bremen', countryCode: 'DE' }))).toBe(false);
    expect(sameEvent(ev(), ev({ countryCode: 'ES' }))).toBe(false);
  });
  it('una data nuova e uno spostamento; un altro numero di tappa no', () => {
    expect(movedEvent(ev(), ev({ start: '2027-04-24' }))).toBe(true);
    expect(movedEvent(ev({ title: 'Costa Rica Freestyle Series 1' }), ev({ title: 'Costa Rica Freestyle Series 2', start: '2027-06-13' }))).toBe(false);
    expect(movedEvent(ev(), ev({ start: '2028-04-10' }))).toBe(false);
  });
  it('ricava la disciplina dal titolo', () => {
    expect(['NoFate Street Jam', 'National - Park', 'Park & Flatland', 'Gypo Trails Jam'].map(discipline)).toEqual(['street', 'park', 'mixed', 'dirt']);
  });
});

describe('scraper eventi: posizione', () => {
  const hit = (name: string, addresstype: string) => ({ name, addresstype, lat: '51.4', lon: '7.0' });
  it('scarta una piazza omonima e usa la citta nel titolo', async () => {
    const search = vi.fn(async (p: URLSearchParams) => (p.get('q')!.startsWith('Kennedyplatz') ? [hit('Kennedyplatz', 'park')] : [hit('Essen', 'city')]));
    expect(await findPlace(ev({ title: 'Einfach Extrem Essen', city: null, venue: 'Kennedyplatz', countryCode: 'DE' }), search)).toMatchObject({ city: 'Essen' });
  });
  it('non accetta un nome solo somigliante', async () => {
    const search = async (p: URLSearchParams) => (p.get('q')!.startsWith('COR,') ? [hit('Corner', 'hamlet')] : []);
    expect(await findPlace(ev({ title: 'American National Championships - Park', city: null, venue: 'COR BMX Park', countryCode: 'US' }), search)).toBeNull();
  });
});

describe('scraper eventi: giro completo', () => {
  const pages: Record<string, string> = Object.fromEntries(SOURCES.map((s) => [s.url, { uci: UCI, fatbmx: FATBMX, freedombmx: FREEDOM, bmxseries: SERIES, backyardbmx: BACKYARD }[s.id]]));
  const run = (over: { known?: KnownEvent[]; download?: (url: string) => Promise<string>; hasTime?: () => boolean } = {}) => collectEvents({
    today: '2026-12-26', known: [], download: async (url) => pages[url] ?? '[]', search: async () => [], ...over,
  });

  it('niente eventi passati, niente doppioni', async () => {
    const { fresh, failures } = await run();
    expect(fresh.map((e) => e.start)).toEqual(['2027-01-09', '2027-01-16', '2027-01-23', '2027-03-19', '2027-08-13', '2027-11-21']);
    expect(failures).toEqual([]);
  });
  it('un evento rifiutato non torna, uno spostato viene segnalato', async () => {
    const known: KnownEvent[] = [
      { id: '1', source: 'freedombmx', title: 'Protect Ya Flow Jam', start: '2027-01-09', end: null, city: 'Heerlen', countryCode: 'NL', rejected: true },
      { id: '2', source: 'manual', title: 'Ride The Dragon', start: '2027-04-02', end: null, city: 'Vilnius', countryCode: 'LT', rejected: false },
    ];
    const { fresh, moved, updated } = await run({ known });
    expect(updated).toEqual([]);
    expect(fresh.map((e) => e.title)).not.toContain('Protect Ya Flow Jam');
    expect(fresh.map((e) => e.title)).not.toContain('Ride The Dragon');
    expect(moved.map((m) => m.now.start)).toEqual(['2027-03-19']);
  });
  it('aggiorna la data solo se cambia sulla fonte da cui arriva', async () => {
    const dragon: KnownEvent = { id: '2', source: 'uci', title: 'Ride The Dragon', start: '2027-04-02', end: null, city: 'Vilnius', countryCode: 'LT', rejected: false };
    const { updated, moved } = await run({ known: [dragon] });
    expect(updated.map((u) => [u.known.id, u.now.start, u.now.end])).toEqual([['2', '2027-03-19', '2027-03-21']]);
    expect(moved).toEqual([]);
    // Anche solo la fine, di un evento che si sovrappone.
    expect((await run({ known: [{ ...dragon, start: '2027-03-19' }] })).updated).toHaveLength(1);
    // Niente da fare: date uguali, evento rifiutato.
    expect((await run({ known: [{ ...dragon, start: '2027-03-19', end: '2027-03-21' }] })).updated).toEqual([]);
    expect((await run({ known: [{ ...dragon, rejected: true }] })).updated).toEqual([]);
  });
  it("un'edizione gia' finita non blocca quella nuova", async () => {
    const past: KnownEvent = { id: '3', source: 'uci', title: 'Ride The Dragon', start: '2026-12-01', end: null, city: 'Vilnius', countryCode: 'LT', rejected: false };
    const { fresh, updated } = await run({ known: [past] });
    expect(fresh.map((e) => e.title)).toContain('Ride The Dragon');
    expect(updated).toEqual([]);
  });
  it('una fonte rotta o vuota viene segnalata e le altre continuano', async () => {
    const { fresh, failures } = await run({ download: async (url) => {
      if (url.includes('uci.org')) throw new Error('risposta 500');
      if (url.includes('fatbmx')) return '<p>nuova grafica</p>';
      return pages[url] ?? '[]';
    } });
    expect(fresh.length).toBeGreaterThan(0);
    expect(failures).toEqual([expect.stringMatching(/^uci: risposta 500/), expect.stringMatching(/^fatbmx: nessun evento/)]);
  });
  it('a tempo finito rimanda invece di perdere eventi', async () => {
    const { fresh, postponed } = await run({ hasTime: () => false });
    expect([fresh.length, postponed]).toEqual([0, 6]);
  });
  it("l'email neutralizza HTML e link pericolosi, e tace se non c'e niente", () => {
    const links = { dashboard: 'https://x.it', approve: () => 'https://x.it/a', reject: () => 'https://x.it/r' };
    const empty = { fresh: [], updated: [], moved: [], news: [], failures: [], postponed: 0, counts: {} };
    expect(buildDigest(empty, [], links)).toBeNull();
    const event = { ...ev({ title: '<img src=x>', sourceUrl: 'javascript:alert(1)' }), place: null };
    const digest = buildDigest(empty, [{ id: '1', event }], links)!;
    expect(digest.subject).toBe('Eventi BMX: 1 da approvare');
    expect(digest.html).not.toMatch(/<img|javascript:/);
    expect(digest.html).toContain('Posizione non trovata');
  });
});
