import { formatEventRange } from '../event-dates';
import { escapeHtml } from '../escape-html';
import { countryName } from './countries';
import type { FoundEvent, Harvest } from './collect';

export interface SavedEvent { id: string; event: FoundEvent }
export interface DigestLinks { dashboard: string; approve: (id: string) => string; reject: (id: string) => string }

const range = (start: string, end: string | null) => formatEventRange({ event_date: start, date_end: end });
const link = (url: string, text: string, color = '#ff6a00') =>
  `<a href="${escapeHtml(/^https:\/\//.test(url) ? url : '#')}" style="color:${color};">${escapeHtml(text)}</a>`;
const section = (title: string, rows: string[]) =>
  (rows.length ? `<h2 style="font-size:17px;color:#ffaa00;margin:28px 0 8px;">${title}</h2>${rows.join('')}` : '');
const row = (html: string) => `<p style="margin:0 0 14px;">${html}</p>`;

/** Una sola email a settimana. Null se non c'e' niente da dire. */
export function buildDigest(harvest: Harvest, saved: SavedEvent[], links: DigestLinks): { subject: string; html: string } | null {
  const { updated, moved, news, failures, postponed } = harvest;
  if (!saved.length && !updated.length && !moved.length && !news.length && !failures.length) return null;

  const html = `<!DOCTYPE html><html lang="it"><body style="background:#0a0a0a;color:#f3ead8;font-family:Arial,sans-serif;margin:0;padding:20px;line-height:1.5;font-size:16px;"><div style="max-width:600px;margin:0 auto;">
<h1 style="font-size:22px;margin:0 0 8px;">Eventi BMX della settimana</h1>
<p>Niente è online finché non lo approvi. ${link(links.dashboard, 'Apri la dashboard')}</p>
${section(`Da approvare (${saved.length})`, saved.map(({ id, event: e }) => row(
    `<b>${escapeHtml(e.title)}</b><br>${escapeHtml(range(e.start, e.end))} · ${escapeHtml([e.place?.city ?? e.city ?? e.venue, countryName(e.countryCode)].filter(Boolean).join(', ') || 'luogo da definire')}`
    + `${e.place ? '' : '<br><span style="color:#ffaa00;">Posizione non trovata: non comparirà sulla mappa</span>'}`
    + `<br>${link(links.approve(id), 'Pubblica', '#00c851')} · ${link(links.reject(id), 'Rifiuta', '#ff6b6b')} · ${link(e.sourceUrl, 'Fonte')}`)))}
${section('Date aggiornate', updated.map(({ known, now }) => row(
    `<b>${escapeHtml(now.title)}</b><br>Prima: ${escapeHtml(range(known.start, known.end))}<br>Ora: ${escapeHtml(range(now.start, now.end))} · ${link(now.sourceUrl, 'Fonte')}`)))}
${section('Data forse cambiata, da controllare', moved.map(({ known, now }) => row(
    `<b>${escapeHtml(now.title)}</b><br>Da noi: ${escapeHtml(range(known.start, known.end))}<br>${link(now.sourceUrl, 'Fonte')}: ${escapeHtml(range(now.start, now.end))}`)))}
${section('Dall’Italia, da leggere', news.map((n) => row(link(n.url, n.title))))}
${section('Fonti con problemi', failures.map((f) => row(escapeHtml(f))))}
${postponed ? `<p>Altri ${postponed} eventi arrivano col prossimo giro.</p>` : ''}
</div></body></html>`;
  const subject = saved.length ? `Eventi BMX: ${saved.length} da approvare` : 'Eventi BMX: aggiornamenti della settimana';
  return { subject, html };
}
