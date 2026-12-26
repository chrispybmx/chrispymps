/**
 * Giro a vuoto dello scraper eventi: legge le fonti vere e stampa la lista.
 * Non scrive nel database e non manda email.
 *   npx tsx scripts/scrape-events-dry-run.ts
 */
import { APP_CONFIG } from '../lib/constants';
import { eventDay, todayInRome } from '../lib/event-dates';
import { collectEvents, type KnownEvent } from '../lib/event-scraper/collect';
import { downloadSource, searchPlace } from '../lib/event-scraper/http';
import { discipline, level } from '../lib/event-scraper/merge';

async function main() {
  const published = JSON.parse(await downloadSource(`${APP_CONFIG.url}/api/events`)) as { data: { id: string; title: string; event_date: string; date_end: string | null; city: string | null; country_code: string | null }[] };
  const known: KnownEvent[] = published.data.map((e) => ({ id: e.id, source: null, title: e.title, start: eventDay(e), end: e.date_end?.slice(0, 10) ?? null, city: e.city, countryCode: e.country_code, rejected: false }));
  const h = await collectEvents({ today: todayInRome(), known, download: downloadSource, search: searchPlace(true) });
  console.log('Letti per fonte:', h.counts);
  for (const e of h.fresh) {
    console.log([e.start, e.end ?? '', e.title, e.place?.city ?? `?? ${e.city ?? e.venue ?? ''}`, e.countryCode ?? '??', discipline(e.title), level(e) ?? '', e.source].join(' | '));
  }
  console.log(`Nuovi: ${h.fresh.length}, senza posizione: ${h.fresh.filter((e) => !e.place).length}`);
  console.log('Date cambiate:', h.moved.map((m) => `${m.now.title}: ${m.known.start} → ${m.now.start}`));
  console.log('Italia:', h.news);
  console.log('Problemi:', h.failures);
}
main().catch((error) => { console.error(error); process.exit(1); });
