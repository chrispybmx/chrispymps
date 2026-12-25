import { APP_CONFIG } from './constants';

export const REPORT_REASONS = [
  'Foto o testo miei, usati senza permesso',
  'Si riconosce una persona o una targa',
  'Riguarda un minore',
  'Proprietà privata o accesso vietato',
  'Offese, odio o molestie',
  'Contenuto illegale',
  'Altro',
] as const;

/** Percorso della pagina segnalata, o null se il link non e' del sito. */
export function reportedPath(input: string, currentHost: string): string | null {
  try {
    const site = new URL(APP_CONFIG.url);
    const url = new URL(input.trim(), site);
    if (!/^https?:$/.test(url.protocol) || ![site.host, currentHost].includes(url.host)) return null;
    return url.pathname;
  } catch { return null; }
}
