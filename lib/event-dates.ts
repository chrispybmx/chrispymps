/**
 * Date degli eventi. Regola unica, usata da calendario, mappa, banner e admin.
 *
 * `event_date` e' un TIMESTAMPTZ, ma chi lo scrive (form pubblico, admin,
 * scraper) manda un'ora «di muro» senza fuso, quindi nel database finisce come
 * UTC. Va riletta in UTC: convertirla all'ora locale faceva comparire «01:00»
 * sugli eventi senza orario e spostava di un'ora o due quelli che ce l'hanno.
 */
interface EventDates { event_date: string; date_end?: string | null }

/** Giorno di inizio, YYYY-MM-DD. */
export const eventDay = (e: EventDates): string => e.event_date.slice(0, 10);

/** Ultimo giorno, YYYY-MM-DD. Ignora una fine precedente all'inizio. */
export function eventLastDay(e: EventDates): string {
  const start = eventDay(e);
  const end = e.date_end?.slice(0, 10);
  return end && end > start ? end : start;
}

/** «15:00», oppure null se l'evento ha solo la data. */
export function eventTime(e: EventDates): string | null {
  const time = e.event_date.slice(11, 16);
  return time && time !== '00:00' ? time : null;
}

/** Oggi in Italia, YYYY-MM-DD, uguale su server (UTC) e browser. */
export const todayInRome = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** Passato solo quando e' finito l'ultimo giorno. */
export const isEventPast = (e: EventDates, today: string): boolean => eventLastDay(e) < today;

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function formatDay(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('it-IT', { ...options, timeZone: 'UTC' });
}

/** «12 giugno 2027» oppure «12 giugno – 14 giugno 2027». */
export function formatEventRange(e: EventDates): string {
  const start = eventDay(e);
  const end = eventLastDay(e);
  const full = { day: 'numeric', month: 'long', year: 'numeric' } as const;
  if (start === end) return formatDay(start, full);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${formatDay(start, sameYear ? { day: 'numeric', month: 'long' } : full)} – ${formatDay(end, full)}`;
}

/** Estremi per un evento .ics di giornata intera: DTEND e' esclusivo. */
export function icsRange(e: EventDates): { start: string; end: string } {
  const compact = (day: string) => day.replace(/-/g, '');
  return { start: compact(eventDay(e)), end: compact(addDays(eventLastDay(e), 1)) };
}
