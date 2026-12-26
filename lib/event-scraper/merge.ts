import { addDays, daysBetween } from '../event-dates';
import type { ScrapedEvent } from './sources';

/** Quanto basta di un evento, trovato o gia' nel database, per confrontarlo. */
export interface Comparable { title: string; start: string; end: string | null; city: string | null; countryCode: string | null }

const NOISE = new Set(['the', 'in', 'of', 'de', 'di', 'a', 'at', 'and', 'bmx', 'jam', 'contest', 'edition', 'uci', 'cycling', 'vol', 'games', 'festival', 'fest']);
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function words(title: string): Set<string> {
  const all = plain(title).replace(/\b20\d\d\b/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
  const strong = all.filter((w) => !NOISE.has(w));
  return new Set(strong.length ? strong : all);
}
const numbers = (w: Set<string>) => [...w].filter((x) => /^\d+$/.test(x)).sort().join();

/** Quota di parole in comune rispetto al titolo piu' corto. */
function overlap(a: Set<string>, b: Set<string>): number {
  return [...a].filter((w) => b.has(w)).length / Math.min(a.size, b.size);
}

/** Stesso evento: date che si toccano (un giorno di tolleranza), paese compatibile, titolo simile. */
export function sameEvent(a: Comparable, b: Comparable): boolean {
  if (a.countryCode && b.countryCode && a.countryCode !== b.countryCode) return false;
  if (a.start > addDays(b.end ?? b.start, 1) || b.start > addDays(a.end ?? a.start, 1)) return false;
  const wa = words(a.title), wb = words(b.title);
  const na = numbers(wa), nb = numbers(wb);
  return !(na && nb && na !== nb) && overlap(wa, wb) >= 0.6;
}

/** Stesso titolo e paese a date diverse, entro sei mesi: probabile spostamento, non edizione nuova. */
export function movedEvent(a: Comparable, b: Comparable): boolean {
  if (!a.countryCode || a.countryCode !== b.countryCode || sameEvent(a, b)) return false;
  const wa = words(a.title), wb = words(b.title);
  return wa.size === wb.size && overlap(wa, wb) === 1 && Math.abs(daysBetween(a.start, b.start)) < 180;
}

/** Unisce i doppioni. L'elenco arriva gia' in ordine di fiducia delle fonti. */
export function mergeEvents(events: ScrapedEvent[]): ScrapedEvent[] {
  const merged: ScrapedEvent[] = [];
  for (const e of events) {
    const twin = merged.find((m) => sameEvent(m, e));
    if (!twin) { merged.push({ ...e }); continue; }
    twin.city ??= e.city;
    twin.venue ??= e.venue;
    twin.countryCode ??= e.countryCode;
  }
  return merged.sort((a, b) => a.start.localeCompare(b.start));
}

export function discipline(title: string): string {
  const has = (re: RegExp) => re.test(title);
  const found = [
    has(/\bpark\b|skatepark|\bbowl\b/i) && 'park', has(/\bflat(land)?\b/i) && 'flatland',
    has(/\bstreet\b/i) && 'street', has(/\b(dirt|trails?)\b/i) && 'dirt',
  ].filter(Boolean) as string[];
  return found.length === 1 ? found[0] : 'mixed';
}

export function level(e: ScrapedEvent): string | null {
  const t = e.title;
  if (/world championships/i.test(t)) return 'uci-wch';
  if (/world cup|^FISE\b/i.test(t)) return 'uci-wc';
  if (/continental championships|european championships/i.test(t)) return 'uci-cc';
  if (/national championships/i.test(t)) return 'national';
  if (/state championships|regional/i.test(t)) return 'regional';
  if (e.source === 'uci' || e.source === 'bmxseries') return 'international';
  return /\bjam\b/i.test(t) ? 'local-jam' : null;
}
