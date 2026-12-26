import { addDays } from '../event-dates';
import { mergeEvents, movedEvent, sameEvent, type Comparable } from './merge';
import { findPlace, type Place, type Search } from './place';
import { ITALIAN_FEEDS, italianFeedUrl, parseItalianNews, SOURCES, type ItalianNews, type ScrapedEvent } from './sources';

export interface KnownEvent extends Comparable { rejected: boolean }
export interface FoundEvent extends ScrapedEvent { place: Place | null }
export interface MovedEvent { known: KnownEvent; now: ScrapedEvent }
export interface Harvest {
  fresh: FoundEvent[];
  moved: MovedEvent[];
  news: ItalianNews[];
  failures: string[];
  /** Trovati ma rimandati al giro dopo: tempo finito. */
  postponed: number;
  counts: Record<string, number>;
}

const HORIZON_DAYS = 400;

export async function collectEvents(options: {
  today: string;
  known: KnownEvent[];
  download: (url: string) => Promise<string>;
  search: Search;
  hasTime?: () => boolean;
}): Promise<Harvest> {
  const { today, known, download, search, hasTime = () => true } = options;
  const failures: string[] = [];
  const counts: Record<string, number> = {};

  // Una fonte che cade non ferma le altre. Zero eventi letti = pagina cambiata, non calendario vuoto.
  const perSource = await Promise.all(SOURCES.map(async (source) => {
    try {
      const events = source.parse(await download(source.url));
      counts[source.id] = events.length;
      if (!events.length) failures.push(`${source.id}: nessun evento letto, la pagina è cambiata?`);
      return events;
    } catch (error) {
      counts[source.id] = 0;
      failures.push(`${source.id}: ${error instanceof Error ? error.message : 'errore'}`);
      return [];
    }
  }));
  const news = (await Promise.all(ITALIAN_FEEDS.map(async (host) => {
    try { return parseItalianNews(await download(italianFeedUrl(host)), host, addDays(today, -8)); } catch (error) {
      failures.push(`${host}: ${error instanceof Error ? error.message : 'errore'}`);
      return [];
    }
  }))).flat();

  const upcoming = perSource.flat().filter((e) => (e.end ?? e.start) >= today && e.start <= addDays(today, HORIZON_DAYS));
  const fresh: FoundEvent[] = [];
  const moved: MovedEvent[] = [];
  let postponed = 0;
  for (const event of mergeEvents(upcoming)) {
    if (known.some((k) => sameEvent(k, event))) continue;
    const before = known.find((k) => movedEvent(k, event));
    if (before) {
      if (!before.rejected) moved.push({ known: before, now: event });
      continue;
    }
    if (!hasTime()) { postponed += 1; continue; }
    // Senza coordinate l'evento entra lo stesso, segnalato nell'email.
    fresh.push({ ...event, place: await findPlace(event, search).catch(() => null) });
  }
  return { fresh, moved, news, failures, postponed, counts };
}
