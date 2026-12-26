import { APP_CONFIG } from '../constants';
import { requestGeocoding } from '../geocoding-server';
import type { Search } from './place';

export async function downloadSource(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { 'User-Agent': `LokalsMaps/1.0 (+${APP_CONFIG.url})` }, signal: AbortSignal.timeout(25_000), cache: 'no-store',
  });
  if (!response.ok) throw new Error(`risposta ${response.status}`);
  return response.text();
}

/** Nominatim passa dal limite condiviso col resto del sito: se e' occupato si aspetta il turno. */
export const searchPlace = (local: boolean): Search => async (params) => {
  for (let attempt = 0; ; attempt += 1) {
    try { return await requestGeocoding('search', params, local); } catch (error) {
      if (!(error instanceof Error) || error.message !== 'busy' || attempt >= 8) throw error;
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
  }
};
