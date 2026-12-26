import { countryCode } from './countries';

export type SourceId = 'bmxseries' | 'freedombmx' | 'uci' | 'fatbmx' | 'backyardbmx';

export interface ScrapedEvent {
  title: string;
  /** YYYY-MM-DD */
  start: string;
  /** YYYY-MM-DD, null se dura un giorno */
  end: string | null;
  city: string | null;
  venue: string | null;
  countryCode: string | null;
  sourceUrl: string;
  source: SourceId;
}

export interface Source {
  id: SourceId;
  url: string;
  parse: (body: string) => ScrapedEvent[];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', eacute: 'é', uuml: 'ü', ouml: 'ö', auml: 'ä' };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? all;
    const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
  });
}

/** Testo della pagina, un pezzo per tag. Con `joinInline` grassetti e link non spezzano la riga. */
export function htmlLines(html: string, joinInline = false): string[] {
  const text = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(span|strong|b|em|i|a|font|u)\b[^>]*>/gi, joinInline ? '' : '\n')
    .replace(/<[^>]+>/g, '\n')
    .replace(/[^\S\n]+/g, ' ');
  return decodeEntities(text).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

function isoDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month, day));
  return month >= 0 && date.getUTCMonth() === month && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null;
}

const DATE_RANGE = /(\d{1,2})(?:st|nd|rd|th)?(?:\s+([A-Za-z]{3,9}))?(?:\s+(\d{4}))?(?:\s*[-–−]\s*(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})(?:\s+(\d{4}))?)?/;

/** «13-14 February 2027», «30 Jul - 01 Aug 2027», «21 March 2027», «2nd - 3rd May 2026». */
export function parseDateRange(text: string): { start: string; end: string | null } | null {
  const m = DATE_RANGE.exec(text);
  if (!m) return null;
  const month = (name?: string) => (name ? MONTHS.indexOf(name.slice(0, 3).toLowerCase()) : -1);
  const lastYear = Number(m[6] ?? m[3]);
  if (!lastYear) return null;
  const firstMonth = month(m[2] ?? m[5]);
  // «30 December - 2 January 2027» comincia l'anno prima.
  const firstYear = m[3] ? Number(m[3]) : m[4] && firstMonth > month(m[5]) ? lastYear - 1 : lastYear;
  const start = isoDay(firstYear, firstMonth, Number(m[1]));
  if (!start) return null;
  const end = m[4] ? isoDay(lastYear, month(m[5]), Number(m[4])) : null;
  return { start, end: end && end > start ? end : null };
}

const DAY = String.raw`\d{1,2}(?:st|nd|rd|th)?`;
const MONTH = '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
const LEADING_DATE = new RegExp(String.raw`^(${DAY}(?:\s+${MONTH})?(?:\s+\d{4})?(?:\s*[-–−]\s*${DAY}\s+${MONTH})?(?:\s+\d{4})?)[\s,.:–-]*(.+)$`, 'i');
const cleanTitle = (t: string) => t.replace(/\s+/g, ' ').replace(/^[\s\-–.,]+|[\s\-–.,]+$/g, '');

// ── UCI: calendario ufficiale ──
interface UciItem { name?: string; venue?: string; country?: string; dates?: string; detailsLink?: { url?: string } }
export function parseUci(body: string): ScrapedEvent[] {
  const data = JSON.parse(body) as { items?: { items?: { items?: UciItem[] }[] }[] };
  const found = new Map<string, ScrapedEvent>();
  for (const item of (data.items ?? []).flatMap((m) => m.items ?? []).flatMap((d) => d.items ?? [])) {
    const dates = parseDateRange(item.dates ?? '');
    if (!item.name || !dates) continue;
    const venue = item.venue && !/^tbc$/i.test(item.venue.trim()) ? item.venue.trim() : null;
    const path = item.detailsLink?.url;
    // Un evento di piu' giorni compare una volta per giorno.
    found.set(`${item.name}|${item.dates}`, {
      title: cleanTitle(item.name), ...dates, city: null, venue, countryCode: countryCode(item.country),
      sourceUrl: path?.startsWith('/') ? `https://www.uci.org${path}` : 'https://www.uci.org/calendar', source: 'uci',
    });
  }
  return [...found.values()];
}

// ── FATBMX: «13-14 February 2027, Titolo, Luogo, Paese. FREESTYLE» ──
export function parseFatbmx(body: string): ScrapedEvent[] {
  const events: ScrapedEvent[] = [];
  const lines = htmlLines(body, true);
  lines.forEach((line, i) => {
    const own = /^(.*?)\s*\b(FREESTYLE|RACE|OLDSKOOL|SHOWTIME|PUMPTRACK)\s*\.?$/.exec(line);
    const label = own?.[2] ?? lines[i + 1];
    if (label !== 'FREESTYLE') return;
    const m = LEADING_DATE.exec(own ? own[1] : line);
    const dates = m && parseDateRange(m[1]);
    if (!m || !dates) return;
    const parts = m[2].split(/,\s*|\.\s+|\.$/).map((p) => p.trim()).filter(Boolean);
    const title = parts.shift();
    if (!title) return;
    const code = countryCode(parts[parts.length - 1]);
    if (code) parts.pop();
    // «Newport Beach, CA. USA»: la sigla dello stato non e' la citta'.
    const places = parts.filter((p) => !/^(tbc|[A-Z]{2})$/i.test(p));
    events.push({
      title: cleanTitle(title), ...dates, city: places[places.length - 1] ?? null, venue: places.join(', ') || null,
      countryCode: code, sourceUrl: 'https://www.fatbmx.com/calendar', source: 'fatbmx',
    });
  });
  return events;
}

// ── freedombmx: dati strutturati schema.org nella pagina ──
interface LdEvent { '@type'?: string; name?: string; url?: string; startDate?: string; endDate?: string; location?: { name?: string; address?: { addressLocality?: string; addressCountry?: string } } }
export function parseFreedombmx(body: string): ScrapedEvent[] {
  const events: ScrapedEvent[] = [];
  for (const [, json] of body.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    let data: unknown;
    try { data = JSON.parse(json); } catch { continue; }
    for (const e of (Array.isArray(data) ? data : [data]) as LdEvent[]) {
      const start = e?.startDate?.slice(0, 10);
      if (e?.['@type'] !== 'Event' || !e.name || !start) continue;
      const end = e.endDate?.slice(0, 10);
      const title = decodeEntities(e.name);
      // Senza scheda del luogo resta il titolo: «… in Hinwil (CH)».
      const hint = /\bin ([^()]+?)(?: \(([A-Z]{2,3})\))?$/.exec(title);
      const address = e.location?.address;
      events.push({
        title: cleanTitle(title.replace(/ in [^()]+?(?: \([A-Z]{2,3}\))?$/, '')), start, end: end && end > start ? end : null,
        city: address?.addressLocality || hint?.[1] || null, venue: e.location?.name ? decodeEntities(e.location.name) : null,
        countryCode: countryCode(address?.addressCountry) ?? countryCode(hint?.[2]) ?? (hint?.[2]?.length === 2 ? hint[2] : null),
        sourceUrl: e.url?.startsWith('https://freedombmx.de/') ? e.url : 'https://freedombmx.de/bmx-termine', source: 'freedombmx',
      });
    }
  }
  return events;
}

// ── BMX Freestyle European Series: «Bern — 13–15 August 2027» ──
export function parseBmxseries(body: string): ScrapedEvent[] {
  const found = new Map<string, ScrapedEvent>();
  const lines = htmlLines(body);
  for (const line of lines) {
    const m = /^([\p{L} .'-]+?) — (\d{1,2}(?: [A-Za-z]+)?[–-]\d{1,2} [A-Za-z]+ \d{4})$/u.exec(line);
    const dates = m && parseDateRange(m[2]);
    if (!m || !dates) continue;
    const city = m[1];
    const at = lines.findIndex((l, i) => l === city && countryCode(lines[i + 1]));
    found.set(city, {
      title: `BMX Freestyle European Series – ${city}`, ...dates, city, venue: null, countryCode: at >= 0 ? countryCode(lines[at + 1]) : null,
      sourceUrl: 'https://www.bmxseries.com/', source: 'bmxseries',
    });
  }
  return [...found.values()];
}

// ── Backyard: «2nd - 3rd May 2026 - Titolo», quasi tutto UK ──
export function parseBackyard(body: string): ScrapedEvent[] {
  const events: ScrapedEvent[] = [];
  const lines = htmlLines(body);
  lines.forEach((line, i) => {
    const m = LEADING_DATE.exec(line);
    const dates = m && /\d{4}/.test(m[1]) ? parseDateRange(m[1]) : null;
    if (!m || !dates || m[2].length > 140 || /cancelled/i.test(line)) return;
    // Il paese non e' scritto: lo si tiene solo se la riga dopo lo dice.
    const next = lines[i + 1] ?? '';
    const code = /\b(USA|France|Germany|Netherlands|Spain|Belgium)\b/.exec(next)?.[1];
    const postcode = /\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/.test(next) || /\b(England|Scotland|Wales|UK)\b/.test(next);
    events.push({
      title: cleanTitle(m[2]), ...dates, city: null, venue: null, countryCode: code ? countryCode(code) : postcode ? 'GB' : null,
      sourceUrl: 'https://backyardbmx.com/pages/bmx-event-calendar', source: 'backyardbmx',
    });
  });
  return events;
}

/** In ordine di fiducia: fra doppioni vince la prima, le altre riempiono i campi vuoti. */
export const SOURCES: Source[] = [
  { id: 'bmxseries', url: 'https://www.bmxseries.com/', parse: parseBmxseries },
  { id: 'freedombmx', url: 'https://freedombmx.de/bmx-termine', parse: parseFreedombmx },
  { id: 'uci', url: 'https://www.uci.org/api/calendar/upcoming?discipline=BFR', parse: parseUci },
  { id: 'fatbmx', url: 'https://www.fatbmx.com/calendar', parse: parseFatbmx },
  { id: 'backyardbmx', url: 'https://backyardbmx.com/pages/bmx-event-calendar', parse: parseBackyard },
];

// ── Italia: nessun calendario, si guardano le notizie di chi organizza ──
export interface ItalianNews { title: string; url: string; date: string }
export const ITALIAN_FEEDS = ['www.tkdirteco.com', 'www.jungle-meran.org', 'www.federciclismo.it'];
export const italianFeedUrl = (host: string) =>
  `https://${host}/wp-json/wp/v2/posts?search=bmx&per_page=20&_fields=date,link,title`;

export function parseItalianNews(body: string, host: string, since: string): ItalianNews[] {
  const posts = JSON.parse(body) as { date?: string; link?: string; title?: { rendered?: string } }[];
  if (!Array.isArray(posts)) throw new Error('risposta inattesa');
  return posts
    .map((p) => ({ title: decodeEntities(p.title?.rendered ?? ''), url: p.link ?? '', date: (p.date ?? '').slice(0, 10) }))
    .filter((p) => p.date >= since && p.url.startsWith(`https://${host}/`)
      && /\b(jam|contest|gara|gare|campionat\w+|freestyle|calendar\w+|king of|coppa|evento)\b/i.test(p.title));
}
