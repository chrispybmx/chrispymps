import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, eventLastDay, eventTime, formatEventRange, icsRange, isEventPast, todayInRome } from '@/lib/event-dates';

const contest = { event_date: '2027-06-12T00:00:00+00:00', date_end: '2027-06-14T00:00:00+00:00' };
const jam = { event_date: '2026-12-24T00:00:00+00:00' };

describe('date degli eventi', () => {
  it('un evento con la sola data non ha orario', () => {
    expect(eventTime(jam)).toBeNull();
    expect(eventTime({ event_date: '2026-12-24' })).toBeNull();
  });
  it("mostra l'ora scritta dall'admin, senza spostarla di fuso", () => {
    expect(eventTime({ event_date: '2026-07-04T15:00:00+00:00' })).toBe('15:00');
  });
  it('oggi non e passato, e un contest di tre giorni resta in programma fino alla fine', () => {
    expect(isEventPast(jam, '2026-12-24')).toBe(false);
    expect(isEventPast(jam, '2026-12-25')).toBe(true);
    expect(isEventPast(contest, '2027-06-14')).toBe(false);
    expect(isEventPast(contest, '2027-06-15')).toBe(true);
  });
  it('ignora una data di fine precedente all inizio', () => {
    expect(eventLastDay({ event_date: '2026-05-10', date_end: '2026-05-01' })).toBe('2026-05-10');
  });
  it('il giorno e quello italiano anche quando il server e in UTC', () => {
    expect(todayInRome(new Date('2026-12-23T23:30:00Z'))).toBe('2026-12-24');
    expect(todayInRome(new Date('2026-07-01T21:30:00Z'))).toBe('2026-07-01');
  });
  it('export .ics: la fine e esclusiva, quindi un giorno in piu', () => {
    expect(icsRange(contest)).toEqual({ start: '20270612', end: '20270615' });
    expect(icsRange({ event_date: '2026-12-31' })).toEqual({ start: '20261231', end: '20270101' });
  });
  it('conta i giorni anche sopra il cambio ora', () => {
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });
  it('scrive gli intervalli', () => {
    expect(formatEventRange(jam)).toBe('24 dicembre 2026');
    expect(formatEventRange(contest)).toBe('12 giugno – 14 giugno 2027');
  });
});
