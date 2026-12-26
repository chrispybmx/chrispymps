'use client';
import { APP_CONFIG } from '@/lib/constants';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import MapIcon from '@/components/MapIcon';
import page from '@/components/SecondaryPage.module.css';
import { addDays, daysBetween, eventDay, eventLastDay, eventTime, formatDay, formatEventRange, icsRange, isEventPast } from '@/lib/event-dates';
import { EVENT_DISCIPLINES, EVENT_LEVELS } from '@/lib/events';
import { distanceKm } from '@/lib/nearby-radar';
import styles from './events.module.css';
import { miniatura } from '@/lib/immagini';

const EventsMap = dynamic(() => import('./EventsMap'), { ssr: false });

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  city?: string | null;
  event_date: string;
  date_end?: string | null;
  cover_url?: string | null;
  link_url?: string | null;
  status: string;
  spot_id?: string | null;
  spot?: { name: string; slug: string } | null;
  slug?: string | null;
  country?: string | null;
  country_code?: string | null;
  discipline?: string | null;
  level?: string | null;
  organizer?: string | null;
  registration_url?: string | null;
  source_url?: string | null;
  lat?: number | null;
  lng?: number | null;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const RADII = [50, 100, 250, 500, 1000, 2500];
/** Lo storico e' lungo: se ne mostra un pezzo per volta. */
const PAST_PAGE = 12;

const icsText = (value: string) => value.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');

/** Scarica l'evento come file .ics (Apple e Google Calendar). */
function downloadICS(e: CalendarEvent) {
  const { start, end } = icsRange(e);
  const url = `${APP_CONFIG.url}/events`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Lokals Maps//Events//IT',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${e.id}@chrispybmx.com`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${icsText(e.title)}`,
    `LOCATION:${icsText([e.location, e.city, e.country].filter(Boolean).join(', '))}`,
    `URL:${url}`,
    `DESCRIPTION:Evento BMX su Lokals Maps. ${url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  // data URL invece di blob: alcuni Safari bloccano il download dei blob
  const link = document.createElement('a');
  link.href = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
  link.download = `${e.title.slice(0, 50).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.ics`;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function whenLabel(e: CalendarEvent, today: string): string {
  const days = daysBetween(today, eventDay(e));
  if (days < 0) return 'In corso';
  if (days === 0) return 'Oggi';
  if (days === 1) return 'Domani';
  return `Tra ${days} giorni`;
}

/** `today` arriva dal server, cosi' server e browser disegnano lo stesso mese. */
export default function EventsCalendar({ events: allEvents, today }: { events: CalendarEvent[]; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [view, setView] = useState<'calendar' | 'map'>('calendar');
  const [country, setCountry] = useState('all');
  const [discipline, setDiscipline] = useState('all');
  const [chosenLevel, setLevel] = useState('all');
  const [search, setSearch] = useState('');
  const [position, setPosition] = useState<{ lat: number; lon: number } | null>(null);
  const [radius, setRadius] = useState(0); // 0 = nessun limite
  const [geoError, setGeoError] = useState('');
  const [pastShown, setPastShown] = useState(PAST_PAGE);

  const countries = useMemo(() => {
    const names = new Map<string, string>();
    for (const e of allEvents) if (e.country_code) names.set(e.country_code, e.country || e.country_code);
    return [...names].sort((a, b) => a[1].localeCompare(b[1], 'it'));
  }, [allEvents]);

  const levels = useMemo(() => {
    const present = new Set(allEvents.filter(e => discipline === 'all' || e.discipline === discipline).map(e => e.level));
    return Object.keys(EVENT_LEVELS).filter(level => present.has(level));
  }, [allEvents, discipline]);
  const level = levels.includes(chosenLevel) ? chosenLevel : 'all';

  const events = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allEvents.filter(e => {
      if (country !== 'all' && e.country_code !== country) return false;
      if (discipline !== 'all' && e.discipline !== discipline) return false;
      if (level !== 'all' && e.level !== level) return false;
      if (query && !`${e.title} ${e.city ?? ''} ${e.country ?? ''} ${e.organizer ?? ''}`.toLowerCase().includes(query)) return false;
      if (position && radius > 0) {
        if (e.lat == null || e.lng == null) return false;
        if (distanceKm(position, { lat: e.lat, lon: e.lng }) > radius) return false;
      }
      return true;
    });
  }, [allEvents, country, discipline, level, search, position, radius]);

  /* Un evento di piu' giorni compare su ogni suo giorno. */
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of events) {
      const last = eventLastDay(e);
      for (let day = eventDay(e), i = 0; day <= last && i < 31; day = addDays(day, 1), i++) {
        map.set(day, [...(map.get(day) ?? []), e]);
      }
    }
    return map;
  }, [events]);

  const upcoming = events.filter(e => !isEventPast(e, today)).sort((a, b) => a.event_date.localeCompare(b.event_date));
  const past = events.filter(e => isEventPast(e, today)).sort((a, b) => b.event_date.localeCompare(a.event_date));
  const next = upcoming[0];

  const first = `${month}-01`;
  const nextMonthFirst = `${addDays(first, 32).slice(0, 7)}-01`;
  const blanks = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // lunedi' = 0
  const days = Array.from({ length: daysBetween(first, nextMonthFirst) }, (_, i) => addDays(first, i));

  const showMonth = (value: string, day: string | null = null) => { setMonth(value); setSelectedDay(day); };
  const filtered = country !== 'all' || discipline !== 'all' || level !== 'all' || !!search || radius > 0;
  const reset = () => { setCountry('all'); setDiscipline('all'); setLevel('all'); setSearch(''); setRadius(0); };

  const locate = () => {
    setGeoError('');
    if (!navigator.geolocation) { setGeoError('Questo browser non può leggere la posizione.'); return; }
    navigator.geolocation.getCurrentPosition(
      pos => {
        setPosition({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setRadius(value => value || 100);
      },
      () => setGeoError('Posizione non disponibile. Controlla i permessi del browser e riprova.'),
      { timeout: 10000 },
    );
  };

  return (
    <>
      {next && (
        <p className={styles.next}>
          <strong>{whenLabel(next, today)}</strong> {next.title}
          <span>{[formatEventRange(next), next.city].filter(Boolean).join(' · ')}</span>
        </p>
      )}

      <div className={styles.tabs}>
        <button type="button" aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}><MapIcon name="calendar" size={18} /> Calendario</button>
        <button type="button" aria-pressed={view === 'map'} onClick={() => setView('map')}><MapIcon name="pin" size={18} /> Mappa</button>
      </div>

      <div className={styles.filters} role="search" aria-label="Filtra gli eventi">
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Evento, città, organizzatore" aria-label="Cerca un evento" />
        <select value={country} onChange={e => setCountry(e.target.value)} aria-label="Paese">
          <option value="all">Tutti i paesi</option>
          {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
        <select value={discipline} onChange={e => setDiscipline(e.target.value)} aria-label="Disciplina">
          <option value="all">Tutte le discipline</option>
          {Object.entries(EVENT_DISCIPLINES).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
        </select>
        {levels.length > 1 && (
          <select value={level} onChange={e => setLevel(e.target.value)} aria-label="Livello">
            <option value="all">Tutti i livelli</option>
            {levels.map(key => <option key={key} value={key}>{EVENT_LEVELS[key]}</option>)}
          </select>
        )}
        {position ? (
          <select value={radius} onChange={e => setRadius(Number(e.target.value))} aria-label="Distanza da te">
            <option value={0}>Qualsiasi distanza</option>
            {RADII.map(km => <option key={km} value={km}>Entro {km.toLocaleString('it-IT')} km</option>)}
          </select>
        ) : (
          <button type="button" onClick={locate}><MapIcon name="route" size={18} /> Vicino a me</button>
        )}
        {filtered && <button type="button" onClick={reset}>Azzera filtri</button>}
      </div>
      {geoError && <p className={styles.alert} role="alert">{geoError}</p>}
      <p className={styles.count} role="status">{filtered ? `${events.length} di ${allEvents.length} eventi` : `${allEvents.length} eventi`}</p>

      {view === 'map' ? <EventsMap events={events} /> : (
        <section className={styles.calendar} aria-label="Calendario">
          <div className={styles.month}>
            <h2 aria-live="polite">{capitalize(formatDay(first, { month: 'long', year: 'numeric' }))}</h2>
            {month !== today.slice(0, 7) && <button type="button" onClick={() => showMonth(today.slice(0, 7), today)}>Oggi</button>}
            <button type="button" className={styles.back} aria-label="Mese precedente" onClick={() => showMonth(addDays(first, -1).slice(0, 7))}><MapIcon name="arrow" size={18} /></button>
            <button type="button" aria-label="Mese successivo" onClick={() => showMonth(nextMonthFirst.slice(0, 7))}><MapIcon name="arrow" size={18} /></button>
          </div>
          <div className={styles.grid}>
            {WEEKDAYS.map(name => <div key={name} className={styles.weekday} aria-hidden="true">{name}</div>)}
            {Array.from({ length: blanks }, (_, i) => <span key={`vuoto-${i}`} />)}
            {days.map(day => {
              const count = byDay.get(day)?.length ?? 0;
              const className = `${styles.day} ${day === today ? styles.today : day < today ? styles.pastDay : ''}`;
              const number = Number(day.slice(8));
              if (!count) return <span key={day} className={className} aria-current={day === today ? 'date' : undefined}>{number}<span className={styles.dots} /></span>;
              return (
                <button key={day} type="button" className={className} aria-pressed={selectedDay === day} aria-current={day === today ? 'date' : undefined}
                  aria-label={`${formatDay(day, { day: 'numeric', month: 'long' })}, ${count === 1 ? '1 evento' : `${count} eventi`}`}
                  onClick={() => setSelectedDay(selectedDay === day ? null : day)}>
                  {number}
                  <span className={styles.dots}>{Array.from({ length: Math.min(count, 3) }, (_, i) => <i key={i} />)}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {view === 'calendar' && selectedDay && (
        <EventList title={capitalize(formatDay(selectedDay, { weekday: 'long', day: 'numeric', month: 'long' }))} events={byDay.get(selectedDay) ?? []} today={today} empty="Nessun evento in questo giorno" />
      )}

      <EventList title="Prossimi eventi" events={upcoming} today={today}
        empty={filtered ? 'Nessun evento in arrivo con questi filtri' : 'Nessun evento in programma. Ne conosci uno? Proponilo.'} />

      {past.length > 0 && (
        <>
          <EventList title="Eventi passati" count={past.length} events={past.slice(0, pastShown)} today={today} />
          {past.length > pastShown && (
            <button type="button" className={`${page.action} ${styles.more}`} onClick={() => setPastShown(value => value + PAST_PAGE)}>Mostra altri eventi passati</button>
          )}
        </>
      )}
    </>
  );
}

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

function EventList({ title, count, events, today, empty }: { title: string; count?: number; events: CalendarEvent[]; today: string; empty?: string }) {
  return (
    <section className={page.section}>
      <h2 className={page.sectionHeading}>{title}{events.length > 0 && <span>{count ?? events.length}</span>}</h2>
      {events.length > 0
        ? <ul className={page.list}>{events.map(e => <li key={e.id}><EventCard event={e} past={isEventPast(e, today)} /></li>)}</ul>
        : <p className={styles.meta}>{empty}</p>}
    </section>
  );
}

function EventCard({ event: e, past }: { event: CalendarEvent; past: boolean }) {
  const [brokenCover, setBrokenCover] = useState(false);
  const day = eventDay(e);
  const time = eventTime(e);
  const multiDay = eventLastDay(e) !== day;
  const place = [e.location, e.city, e.country].filter(Boolean).join(' · ');
  const details = [
    e.discipline && (EVENT_DISCIPLINES[e.discipline]?.label ?? e.discipline),
    e.level && (EVENT_LEVELS[e.level] ?? e.level),
    e.organizer,
  ].filter(Boolean).join(' · ');
  const site = e.registration_url || e.link_url || e.source_url;

  return (
    <article className={`${styles.event} ${past ? styles.past : ''}`}>
      <div className={styles.date}>
        <b>{Number(day.slice(8))}</b>
        <span>{formatDay(day, { month: 'short' })}<br />{day.slice(0, 4)}</span>
      </div>
      <div className={styles.body}>
        <h3>{e.title}</h3>
        {(multiDay || time) && <p className={styles.meta}>{[multiDay && formatEventRange(e), time && `Ore ${time}`].filter(Boolean).join(' · ')}</p>}
        {place && <p className={styles.meta}>{place}</p>}
        {details && <p className={styles.meta}>{details}</p>}
        {e.description && <p className={styles.description}>{e.description}</p>}
        <div className={styles.links}>
          {!past && <button type="button" onClick={() => downloadICS(e)}>Aggiungi al calendario</button>}
          {site && /^https?:\/\//i.test(site) && <a href={site} target="_blank" rel="noopener noreferrer">{e.registration_url && !past ? 'Iscriviti' : 'Sito dell’evento'}</a>}
          {e.spot && <Link href={`/map/spot/${e.spot.slug}`}>Vai allo spot</Link>}
        </div>
      </div>
      {/* Molte locandine stanno su siti esterni: se spariscono, sparisce anche il riquadro. */}
      {e.cover_url && !brokenCover && <img className={styles.poster} src={miniatura(e.cover_url, 800)} alt={`Locandina di ${e.title}`} loading="lazy" onError={() => setBrokenCover(true)} />}
    </article>
  );
}
