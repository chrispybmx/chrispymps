import type { SupabaseClient } from '@supabase/supabase-js';
import { sendModerationDecision } from '@/lib/email';

export const REASON_REQUIRED = 'Scrivi il motivo (almeno 5 caratteri): arriva a chi ha pubblicato.';

/** Motivo scritto dall'admin, oppure null se manca o e' troppo corto. */
export function readReason(value: unknown): string | null {
  const reason = typeof value === 'string' ? value.trim().slice(0, 1000) : '';
  return reason.length >= 5 ? reason : null;
}

/** Spiega per email a chi ha pubblicato cosa e' stato deciso e perche' (art. 17 DSA).
 *  Non blocca la moderazione: se l'email non parte, l'admin legge l'avviso. */
export async function notifyModeration(sb: SupabaseClient, notice: {
  userId?: string | null; email?: string | null; item: string; decision: string; reason: string;
}): Promise<string | null> {
  try {
    let to = notice.email ?? null;
    if (notice.userId) {
      const { data, error } = await sb.auth.admin.getUserById(notice.userId);
      if (error) throw new Error(error.message);
      to = data.user?.email ?? to;
    }
    if (!to) return null;
    await sendModerationDecision({ to, item: notice.item, decision: notice.decision, reason: notice.reason });
    return null;
  } catch (e) {
    console.error('[moderation-notice]', e instanceof Error ? e.message : 'errore');
    return 'email con il motivo non inviata';
  }
}
