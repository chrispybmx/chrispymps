import type { Metadata } from 'next';
import { APP_CONFIG, TIPI_SPOT } from './constants';
import type { Spot } from './types';

export const PRIVATE_ROBOTS: Metadata['robots'] = {
  index: false, follow: false, googleBot: { index: false, follow: false },
};

const MAX_TITLE = 60;
const MAX_DESCRIPTION = 160;

/** Oltre i 60 caratteri Google taglia: meglio perdere la firma che il luogo. */
export function pageTitle(title: string): Metadata['title'] {
  return `${title} | ${APP_CONFIG.siteName}`.length > MAX_TITLE ? { absolute: title } : title;
}

/** Descrizione del rider se basta da sola, altrimenti completata con quella
 *  generica: "Spot a Silandro" ripetuto su tre schede non distingue niente. */
export function pageDescription(own: string | null | undefined, fallback: string): string {
  const text = (own ?? '').replace(/\s+/g, ' ').trim();
  const full = !text ? fallback : text.length >= 70 ? text : `${/[.!?]$/.test(text) ? text : `${text}.`} ${fallback}`;
  if (full.length <= MAX_DESCRIPTION) return full;
  return `${full.slice(0, MAX_DESCRIPTION - 1).replace(/\s+\S*$/, '').replace(/[\s,;:.]+$/, '')}…`;
}

/** "a Milano", "ad Aosta". */
export function inCity(city: string): string {
  return `${/^[aàáâä]/i.test(city) ? 'ad' : 'a'} ${city}`;
}

const SEARCH_LABELS: Partial<Record<Spot['type'], string>> = {
  park: 'Skatepark', bowl: 'Bowl', pumptrack: 'Pump track', trail: 'Dirt jump',
};

/** Titolo con le parole che si cercano: "Moruzzi skatepark a Pavia", non "Spot Park". */
export function spotTitle(name: string, type: Spot['type'], place: string): string {
  const where = place ? ` ${inCity(place)}` : '';
  const label = SEARCH_LABELS[type] ?? `Spot ${TIPI_SPOT[type].label}`;
  const plain = (value: string) => value.toLowerCase().replace(/[^a-z]/g, '');
  return plain(name).includes(plain(label)) ? `${name}${where}` : `${name} · ${label}${where}`;
}

/** "Skatepark" solo dove un park c'e' davvero. */
export function cityHeading(city: string, spots: Pick<Spot, 'type'>[]): string {
  const hasPark = spots.some(spot => spot.type === 'park' || spot.type === 'bowl');
  return `${hasPark ? 'Skatepark e spot BMX' : 'Spot BMX e skate'} ${inCity(city)}`;
}

/** Omit unknown dates; never claim an update happened at crawl time. */
export function seoDate(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}

export function spotStructuredData(spot: Spot) {
  const url = `${APP_CONFIG.url}/map/spot/${encodeURIComponent(spot.slug)}`;
  const country = spot.country_code && /^[a-z]{2}$/i.test(spot.country_code)
    ? spot.country_code.toUpperCase() : spot.country || undefined;
  const hasCoordinates = Number.isFinite(spot.lat) && Math.abs(spot.lat) <= 90 && Number.isFinite(spot.lon) && Math.abs(spot.lon) <= 180;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage', '@id': `${url}#webpage`, url, name: spot.name,
        isPartOf: { '@id': `${APP_CONFIG.url}/#website` },
        mainEntity: { '@id': `${url}#place` },
        datePublished: seoDate(spot.approved_at), dateModified: seoDate(spot.updated_at),
        ...(spot.submitted_by_username ? { author: {
          '@type': 'Person', name: `@${spot.submitted_by_username}`,
          url: `${APP_CONFIG.url}/u/${encodeURIComponent(spot.submitted_by_username)}`,
        } } : {}),
      },
      {
        '@type': 'Place', '@id': `${url}#place`, url, name: spot.name,
        description: spot.description || `${TIPI_SPOT[spot.type].label}${spot.city ? ` · ${spot.city}` : ''}`,
        ...(hasCoordinates ? { geo: { '@type': 'GeoCoordinates', latitude: spot.lat, longitude: spot.lon } } : {}),
        ...(spot.city || country ? { address: { '@type': 'PostalAddress', addressLocality: spot.city || undefined, addressCountry: country } } : {}),
        ...(spot.spot_photos?.length ? { image: spot.spot_photos.map(photo => photo.url) } : {}),
      },
    ] as const,
  };
}

export function cityCollectionData(city: string, url: string, spots: Pick<Spot, 'slug' | 'name'>[]) {
  return {
    '@context': 'https://schema.org', '@type': 'CollectionPage', '@id': `${url}#webpage`,
    name: `Spot BMX e skate ${inCity(city)}`, url,
    description: `${spots.length} spot ${inCity(city)} ${spots.length === 1 ? 'pubblicato' : 'pubblicati'} dalla community.`,
    isPartOf: { '@id': `${APP_CONFIG.url}/#website` },
    mainEntity: {
      '@type': 'ItemList', numberOfItems: spots.length,
      itemListElement: spots.map((spot, index) => ({
        '@type': 'ListItem', position: index + 1, name: spot.name,
        url: `${APP_CONFIG.url}/map/spot/${encodeURIComponent(spot.slug)}`,
      })),
    },
  };
}
