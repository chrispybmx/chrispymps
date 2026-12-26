import { addDays } from '../event-dates';
import { mergeEvents, movedEvent, sameEvent, type Comparable } from './merge';
import { findPlace, type Place, type Search } from './place';
import { ITALIAN_FEEDS, italianFeedUrl, parseItalianNews, SOURCES, type ItalianNews, type ScrapedEvent } from './sources';

export interface KnownEvent extends Comparable { id: string; source: string | null; rejected: boolean }
export interface FoundEvent extends ScrapedEvent { place: Place | null }
export interface MovedEvent { known: KnownEvent; now: ScrapedEvent }
export interface Harvest {
  fresh: FoundEvent[];
  /** Data cambiata dalla stessa fonte da cui l'evento arriva: si aggiorna. */
  updated: MovedEvent[];
  /** Data diversa da un'altra fonte, o evento inserito a mano: si segnala e basta. */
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
  const updated: MovedEvent[] = [];
  const moved: MovedEvent[] = [];
  let postponed = 0;
  for (const event of mergeEvents(upcoming)) {
    const same = known.find((k) => sameEvent(k, event));
    // Un evento gia' finito non si sposta: quella nuova e' un'altra edizione.
    const before = same ?? known.find((k) => (k.end ?? k.start) >= today && movedEvent(k, event));
    if (before) {
      const changed = before.start !== event.start || before.end !== event.end;
      if (changed && !before.rejected) {
        if (before.source === event.source) updated.push({ known: before, now: event });
        else if (!same) moved.push({ known: before, now: event });
      }
      continue;
    }
    if (!hasTime()) { postponed += 1; continue; }
    // Senza coordinate l'evento entra lo stesso, segnalato nell'email.
    fresh.push({ ...event, place: await findPlace(event, search).catch(() => null) });
  }
  return { fresh, updated, moved, news, failures, postponed, counts };
}
