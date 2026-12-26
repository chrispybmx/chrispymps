/** Change version whenever this exact consent text or its purpose changes. */
export const NEWSLETTER_CONSENT_VERSION = '2026-12-26-v3';
export const NEWSLETTER_CONSENT_TEXT = 'Ho almeno 16 anni e desidero ricevere via email la newsletter BMX di Lokals Maps. Posso revocare il consenso in qualsiasi momento dal profilo o dal link in ogni newsletter. Ho letto l’informativa privacy.';
export const NEWSLETTER_WITHDRAWAL_TEXT = 'Revoco il consenso alla newsletter BMX di Lokals Maps.';

/** Testo mostrato per ogni versione accettata: si registra quello che la persona ha letto.
 *  La v2 serve al modulo su chrispybmx.com/newsletter finche' non viene aggiornato. */
export const NEWSLETTER_CONSENT_TEXTS = {
  [NEWSLETTER_CONSENT_VERSION]: NEWSLETTER_CONSENT_TEXT,
  '2026-12-25-v2': 'Ho almeno 16 anni e desidero ricevere via email la newsletter BMX di RideLokals. Posso revocare il consenso in qualsiasi momento dal profilo o dal link in ogni newsletter. Ho letto l’informativa privacy.',
};
export type NewsletterConsentVersion = keyof typeof NEWSLETTER_CONSENT_TEXTS;
