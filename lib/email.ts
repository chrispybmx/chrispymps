import { Resend } from 'resend';
import { generateApproveToken, generateRejectToken, generateEventActionToken } from './auth';
import { APP_CONFIG } from './constants';
import type { Spot, Contributor } from './types';

/** Escapa i caratteri HTML speciali per prevenire XSS nelle email HTML */
function escapeHtml(str: string | null | undefined): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let _resend: Resend | null = null;
function resend(): Resend {
  if (!_resend) {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error('RESEND_API_KEY mancante');
    _resend = new Resend(key);
  }
  return _resend;
}

const FROM_EMAIL = 'Lokals Maps <noreply@chrispybmx.com>';

// ===== EMAIL ALL'ADMIN: nuovo spot da moderare =====
export async function sendAdminNotification(spot: Spot, contributor: Contributor): Promise<void> {
  const approveToken  = generateApproveToken(spot.id);
  const rejectToken   = generateRejectToken(spot.id);   // BUG-FIX: token dedicato con separatore '|'
  const baseUrl       = APP_CONFIG.url;

  const approveUrl = `${baseUrl}/api/admin/approve?token=${approveToken}`;
  const rejectUrl  = `${baseUrl}/api/admin/reject?token=${rejectToken}`;
  const adminUrl   = `${baseUrl}/admin`;

  // SEC-FIX: escape tutti i campi user-controlled per prevenire XSS in webmail
  const eName = escapeHtml(spot.name);
  const eType = escapeHtml(spot.type);
  const eCity = escapeHtml(spot.city ?? '—');
  const eCondition = escapeHtml(spot.condition);
  const eSurface = escapeHtml(spot.surface ?? '—');
  const eDescription = escapeHtml(spot.description);
  const eGuardians = escapeHtml(spot.guardians);
  const eContribName = escapeHtml(contributor.name);
  const eContribEmail = escapeHtml(contributor.email);
  const eInstagram = escapeHtml(contributor.instagram_handle);

  const { error } = await resend().emails.send({
    from:    FROM_EMAIL,
    to:      APP_CONFIG.adminEmail,
    subject: `Nuovo spot: ${spot.name}${spot.city ? ` (${spot.city})` : ''}`,
    html: `
<!DOCTYPE html>
<html lang="it">
<head><meta charset="UTF-8"><style>
  body { background:#0a0a0a; color:#f3ead8; font-family:'Courier New',monospace; margin:0; padding:20px; }
  .card { background:#1a1a1a; border:1px solid #ff6a00; border-radius:4px; padding:24px; max-width:560px; margin:0 auto; }
  h1 { color:#ff6a00; font-size:22px; margin:0 0 16px; }
  .row { display:flex; gap:8px; margin:6px 0; }
  .label { color:#888; min-width:120px; }
  .val { color:#f3ead8; }
  .btn { display:inline-block; padding:12px 24px; border-radius:2px; text-decoration:none; font-weight:bold; font-size:15px; margin:6px 6px 0 0; }
  .btn-approve { background:#00c851; color:#000; }
  .btn-reject  { background:#ff6a00; color:#000; }
  .btn-admin   { background:#2a2a2a; color:#f3ead8; border:1px solid #3a3a3a; }
  .sep { border:none; border-top:1px solid #2a2a2a; margin:20px 0; }
</style></head>
<body><div class="card">
  <h1>Nuovo spot da moderare</h1>
  <div class="row"><span class="label">Nome:</span>      <span class="val">${eName}</span></div>
  <div class="row"><span class="label">Tipo:</span>      <span class="val">${eType}</span></div>
  <div class="row"><span class="label">Città:</span>     <span class="val">${eCity}</span></div>
  <div class="row"><span class="label">Condizione:</span><span class="val">${eCondition}</span></div>
  <div class="row"><span class="label">Superficie:</span><span class="val">${eSurface}</span></div>
  <div class="row"><span class="label">Cera:</span>      <span class="val">${spot.wax_needed ? 'Sì' : 'No'}</span></div>
  ${eDescription ? `<div class="row"><span class="label">Descrizione:</span><span class="val">${eDescription}</span></div>` : ''}
  ${eGuardians ? `<div class="row"><span class="label">Note accesso:</span><span class="val">${eGuardians}</span></div>` : ''}
  <div class="row"><span class="label">GPS:</span>       <span class="val">${spot.lat.toFixed(6)}, ${spot.lon.toFixed(6)}</span></div>
  <hr class="sep">
  <div class="row"><span class="label">Da:</span>        <span class="val">${eContribName} (${eContribEmail})</span></div>
  ${eInstagram ? `<div class="row"><span class="label">Instagram:</span><span class="val">@${eInstagram}</span></div>` : ''}
  <hr class="sep">
  <a href="${approveUrl}" class="btn btn-approve">Guarda e approva</a>
  <a href="${rejectUrl}"  class="btn btn-reject">Guarda e rifiuta</a>
  <a href="${adminUrl}"   class="btn btn-admin">Dashboard admin</a>
  <hr class="sep">
  <p style="color:#888;font-size:11px;">
  I link aprono una pagina con le foto: niente viene deciso finché non tocchi
  un bottone lì dentro. Prima bastava aprire il link — e i filtri antispam,
  che seguono i link da soli, potevano approvare al posto tuo.<br><br>
  Spot ID: ${spot.id}<br>
  I link scadono dopo 72 ore.</p>
</div></body></html>
    `.trim(),
  });
  if (error) throw new Error(`Resend admin notification: ${error.message}`);
}

// ===== EMAIL AL CONTRIBUTOR: conferma ricezione =====
export async function sendContributorConfirmation(
  contributor: Contributor,
  spot: Spot
): Promise<void> {
  const eName = escapeHtml(spot.name);
  const eCity = escapeHtml(spot.city);
  const eContribName = escapeHtml(contributor.name);

  await resend().emails.send({
    from:    FROM_EMAIL,
    to:      contributor.email,
    subject: `Spot ricevuto: ${spot.name}`,
    html: `
<!DOCTYPE html>
<html lang="it">
<head><meta charset="UTF-8"><style>
  body { background:#0a0a0a; color:#f3ead8; font-family:'Courier New',monospace; margin:0; padding:20px; }
  .card { background:#1a1a1a; border:1px solid #ff6a00; border-radius:4px; padding:24px; max-width:560px; margin:0 auto; }
  h1 { color:#ff6a00; font-size:22px; margin:0 0 12px; }
  p { margin:8px 0; line-height:1.6; }
  .highlight { color:#ffce4d; }
  .sig { margin-top:24px; color:#888; }
</style></head>
<body><div class="card">
  <h1>Spot ricevuto</h1>
  <p>Ciao <span class="highlight">${eContribName}</span>,</p>
  <p>ho ricevuto il tuo spot <strong>${eName}</strong>${eCity ? ` a ${eCity}` : ''}.</p>
  <p>Gli do un'occhiata il prima possibile. Se è tutto ok lo troverai sulla mappa entro 24-48 ore.</p>
  <p>Grazie per contribuire alla mappa: senza gente come te questo progetto non esisterebbe.</p>
  <div class="sig">
    <p>Chrispy<br>
    <a href="https://www.instagram.com/chriceresato" style="color:#ff6a00;">@chriceresato</a> |
    <a href="${APP_CONFIG.mapUrl}" style="color:#ff6a00;">${APP_CONFIG.host}</a></p>
  </div>
</div></body></html>
    `.trim(),
  });
}

// ===== EMAIL AL CONTRIBUTOR: spot approvato =====
export async function sendApprovalEmail(
  contributor: Contributor,
  spot: Spot
): Promise<void> {
  const spotUrl = `${APP_CONFIG.url}/map/spot/${spot.slug}`;
  const eName = escapeHtml(spot.name);
  const eCity = escapeHtml(spot.city);
  const eContribName = escapeHtml(contributor.name);

  await resend().emails.send({
    from:    FROM_EMAIL,
    to:      contributor.email,
    subject: `Il tuo spot è online: ${spot.name}`,
    html: `
<!DOCTYPE html>
<html lang="it">
<head><meta charset="UTF-8"><style>
  body { background:#0a0a0a; color:#f3ead8; font-family:'Courier New',monospace; margin:0; padding:20px; }
  .card { background:#1a1a1a; border:1px solid #00c851; border-radius:4px; padding:24px; max-width:560px; margin:0 auto; }
  h1 { color:#00c851; font-size:22px; margin:0 0 12px; }
  p { margin:8px 0; line-height:1.6; }
  .highlight { color:#ffce4d; }
  .btn { display:inline-block; background:#ff6a00; color:#000; padding:12px 24px; text-decoration:none; border-radius:2px; font-weight:bold; margin-top:16px; }
  .sig { margin-top:24px; color:#888; }
</style></head>
<body><div class="card">
  <h1>Spot approvato</h1>
  <p>Ciao <span class="highlight">${eContribName}</span>,</p>
  <p>il tuo spot <strong>${eName}</strong>${eCity ? ` a ${eCity}` : ''} è ora visibile sulla mappa.</p>
  <p>Condividilo con la crew: ogni link condiviso aiuta la mappa a crescere.</p>
  <a href="${spotUrl}" class="btn">Vedi il tuo spot →</a>
  <div class="sig">
    <p>Chrispy<br>
    <a href="https://www.instagram.com/chriceresato" style="color:#ff6a00;">@chriceresato</a></p>
  </div>
</div></body></html>
    `.trim(),
  });
}

// ===== EMAIL ALL'ADMIN: nuovo evento proposto da utente =====
export async function sendEventSubmissionNotification(params: {
  eventId: string;
  title: string;
  description?: string | null;
  location?: string | null;
  city?: string | null;
  eventDate: string;
  linkUrl?: string | null;
  coverUrl?: string | null;
  contributorUsername: string;
  contributorEmail: string;
}): Promise<void> {
  const eTitle = escapeHtml(params.title);
  const eDesc = escapeHtml(params.description ?? '');
  const eLoc = escapeHtml(params.location ?? '');
  const eCity = escapeHtml(params.city ?? '');
  const eDate = escapeHtml(params.eventDate);
  const eLink = escapeHtml(params.linkUrl ?? '');
  const eCover = escapeHtml(params.coverUrl ?? '');
  const eUser = escapeHtml(params.contributorUsername);
  const eUserEmail = escapeHtml(params.contributorEmail);

  const adminUrl = `${APP_CONFIG.url}/admin?tab=events`;
  // Moderazione one-click via token HMAC (7 giorni) — stesso pattern dei link spot
  const approveUrl = `${APP_CONFIG.url}/api/admin/events/moderate?action=approve&token=${generateEventActionToken(params.eventId, 'approve')}`;
  const rejectUrl  = `${APP_CONFIG.url}/api/admin/events/moderate?action=reject&token=${generateEventActionToken(params.eventId, 'reject')}`;

  await resend().emails.send({
    from:    FROM_EMAIL,
    to:      APP_CONFIG.adminEmail,
    subject: `Nuovo evento proposto: ${params.title}${params.city ? ` (${params.city})` : ''}`,
    html: `
<!DOCTYPE html>
<html lang="it">
<head><meta charset="UTF-8"><style>
  body { background:#0a0a0a; color:#f3ead8; font-family:'Courier New',monospace; margin:0; padding:20px; }
  .card { background:#1a1a1a; border:1px solid #ffaa00; border-radius:4px; padding:24px; max-width:560px; margin:0 auto; }
  h1 { color:#ffaa00; font-size:22px; margin:0 0 16px; }
  .row { display:flex; gap:8px; margin:6px 0; }
  .label { color:#888; min-width:120px; }
  .val { color:#f3ead8; }
  .btn { display:inline-block; padding:12px 24px; border-radius:2px; text-decoration:none; font-weight:bold; font-size:15px; margin:6px 6px 0 0; background:#ff6a00; color:#000; }
  .sep { border:none; border-top:1px solid #2a2a2a; margin:20px 0; }
  .cover { width:100%; max-width:520px; border-radius:4px; margin-top:8px; }
</style></head>
<body><div class="card">
  <h1>Nuovo evento da moderare</h1>
  <div class="row"><span class="label">Titolo:</span><span class="val">${eTitle}</span></div>
  <div class="row"><span class="label">Data:</span><span class="val">${eDate}</span></div>
  ${eCity ? `<div class="row"><span class="label">Città:</span><span class="val">${eCity}</span></div>` : ''}
  ${eLoc ? `<div class="row"><span class="label">Luogo:</span><span class="val">${eLoc}</span></div>` : ''}
  ${eDesc ? `<div class="row"><span class="label">Descrizione:</span><span class="val">${eDesc}</span></div>` : ''}
  ${eLink ? `<div class="row"><span class="label">Link:</span><span class="val"><a href="${eLink}" style="color:#ff6a00;">${eLink}</a></span></div>` : ''}
  ${eCover ? `<img src="${eCover}" alt="Cover" class="cover">` : ''}
  <hr class="sep">
  <div class="row"><span class="label">Da:</span><span class="val">@${eUser} (${eUserEmail})</span></div>
  <hr class="sep">
  <a href="${approveUrl}" class="btn" style="background:#00c851;">Guarda e pubblica</a>
  <a href="${rejectUrl}" class="btn" style="background:#ff4444;color:#fff;">Guarda e rifiuta</a>
  <p style="color:#888;font-size:12px;margin-top:8px;">I link aprono una pagina di conferma. Validi 7 giorni, senza login.</p>
  <hr class="sep">
  <a href="${adminUrl}" style="color:#ff6a00;font-size:13px;">Oppure apri la dashboard admin</a>
  <hr class="sep">
  <p style="color:#888;font-size:11px;">Event ID: ${params.eventId}</p>
</div></body></html>
    `.trim(),
  });
}

// ===== EMAIL ALL'ADMIN: riepilogo settimanale dello scraper eventi =====
export async function sendEventsDigest(mail: { subject: string; html: string }): Promise<void> {
  const { error } = await resend().emails.send({ from: FROM_EMAIL, to: APP_CONFIG.adminEmail, ...mail });
  if (error) throw new Error('riepilogo eventi non inviato');
}

// ===== DECISIONI DI MODERAZIONE E SEGNALAZIONI =====
const MAIL_STYLE = 'background:#0a0a0a;color:#f3ead8;font-family:Arial,sans-serif;margin:0;padding:20px;line-height:1.6;font-size:16px;';
const CARD_STYLE = 'background:#1a1a1a;border:1px solid #3a3a3a;border-radius:4px;padding:24px;max-width:560px;margin:0 auto;';

/** `html` deve arrivare gia' con i campi scritti dagli utenti passati da escapeHtml. */
async function sendPlainMail(to: string, subject: string, title: string, html: string, replyTo: string = APP_CONFIG.adminEmail): Promise<void> {
  const { error } = await resend().emails.send({
    from: FROM_EMAIL, to, replyTo,
    subject: subject.replace(/[\r\n]+/g, ' ').slice(0, 200),
    html: `<!DOCTYPE html><html lang="it"><head><meta charset="UTF-8"></head><body style="${MAIL_STYLE}"><div style="${CARD_STYLE}"><h1 style="font-size:22px;margin:0 0 12px;">${title}</h1>${html}</div></body></html>`,
  });
  if (error) throw new Error(`Resend: ${error.message}`);
}

const quote = (text: string) => `<p style="background:#0a0a0a;padding:12px;border-radius:4px;">${escapeHtml(text).replace(/\n/g, '<br>')}</p>`;
const link = (path: string, label: string) => `<a href="${APP_CONFIG.url}${path}" style="color:#ff6a00;">${label}</a>`;

/** A chi ha pubblicato: cosa e' stato deciso, perche', su che base e come contestarlo. */
export async function sendModerationDecision(p: { to: string; item: string; decision: string; reason: string }): Promise<void> {
  await sendPlainMail(p.to, `${p.item}: ${p.decision}`, escapeHtml(`${p.item}: ${p.decision}`), `
    <p>Motivo:</p>${quote(p.reason)}
    <p>La decisione si basa sulle ${link('/regole', 'regole')} e sui ${link('/termini', 'Termini d’uso')}. L’ha presa una persona, non un sistema automatico.</p>
    <p>Non sei d’accordo? Rispondi a questa email e la riguardo. Puoi comunque rivolgerti a un giudice.</p>
    <p>Chrispy</p>`);
}

/** Avviso all'admin di una nuova segnalazione. */
export async function sendReportNotification(p: { reason: string; details: string }): Promise<void> {
  await sendPlainMail(APP_CONFIG.adminEmail, `Nuova segnalazione: ${p.reason}`, 'Nuova segnalazione',
    `<p><strong>${escapeHtml(p.reason)}</strong></p>${quote(p.details)}<p>${link('/admin/segnalazioni', 'Apri le segnalazioni')}</p>`);
}

/** Ricevuta a chi segnala. Niente testo suo dentro: l'indirizzo non e' verificato. */
export async function sendReportReceipt(to: string): Promise<void> {
  await sendPlainMail(to, 'Segnalazione ricevuta', 'Segnalazione ricevuta',
    '<p>La tua segnalazione è arrivata. La legge una persona e ti scrivo qui cosa ho deciso e perché.</p><p>Se non l’hai mandata tu, ignora questa email.</p><p>Chrispy</p>');
}

/** Esito a chi ha segnalato. */
export async function sendReportOutcome(to: string, outcome: string): Promise<void> {
  await sendPlainMail(to, 'Esito della tua segnalazione', 'Ho guardato la tua segnalazione',
    `${quote(outcome)}<p>L’ha valutata una persona. Se non sei d’accordo rispondi a questa email. Puoi comunque rivolgerti a un giudice.</p><p>Chrispy</p>`);
}
