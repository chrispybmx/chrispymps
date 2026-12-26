import { countryName } from './countries';
import type { ScrapedEvent } from './sources';

export interface Place { lat: number; lng: number; city: string }
/** Una ricerca su Nominatim; deve gia' rispettare il limite di una richiesta al secondo. */
export type Search = (params: URLSearchParams) => Promise<unknown>;

interface Hit { lat?: string; lon?: string; name?: string; addresstype?: string }
const SETTLEMENTS = new Set(['city', 'town', 'village', 'municipality', 'hamlet', 'suburb', 'borough', 'city_district']);
const AREAS = new Set(['county', 'state_district', 'province']);
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * Cerca la localita' dell'evento. Vale solo se il risultato e' un centro abitato:
 * una via o un parco omonimi portano in un'altra citta' («Kennedyplatz» a Essen
 * veniva trovata a Kaiserslautern). Meglio nessun punto che un punto sbagliato.
 */
export async function findPlace(event: ScrapedEvent, search: Search): Promise<Place | null> {
  if (!event.countryCode) return null;
  const withoutPark = event.venue?.replace(/\([^)]*\)/g, ' ').replace(/\b(skate ?park|freestyle park|bmx park|sports? park)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  const lastWord = /([\p{Lu}][\p{L}'-]{3,})$/u.exec(event.title)?.[1];
  // `guess`: testo dedotto da noi, vale solo se il nome trovato e' proprio quello («COR BMX Park» dava «Corner»).
  const tries: { q: string; guess: boolean }[] = [];
  const add = (q: string | null | undefined, guess: boolean) => {
    if (q && !tries.some((t) => plain(t.q) === plain(q))) tries.push({ q, guess });
  };
  add(event.city, false);
  add(event.venue, false);
  add(withoutPark, true);
  add(lastWord, true);

  for (const { q, guess } of tries) {
    const hits = await search(new URLSearchParams({
      q: `${q}, ${countryName(event.countryCode)}`, countrycodes: event.countryCode.toLowerCase(),
      format: 'jsonv2', limit: '3', 'accept-language': 'en,it',
    }));
    if (!Array.isArray(hits)) continue;
    const hit = (hits as Hit[]).find((h) => {
      const type = h.addresstype ?? '';
      if (guess) return SETTLEMENTS.has(type) && plain(h.name ?? '') === plain(q);
      return SETTLEMENTS.has(type) || AREAS.has(type);
    });
    const lat = Number(hit?.lat), lng = Number(hit?.lon);
    if (hit?.name && Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng, city: hit.name };
  }
  return null;
}
