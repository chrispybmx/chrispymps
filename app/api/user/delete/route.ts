import { NextRequest, NextResponse } from 'next/server';
import { chooseNewsletter, newsletterPreferencesEnabled } from '@/lib/newsletter-preferences';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase';

/**
 * DELETE /api/user/delete
 *
 * Cancella l'account utente mantenendo gli spot approvati come contributi anonimi.
 *
 * Strategia:
 * 1. Anonimizza spot approvati (restano sulla mappa come "Community Lokals Maps")
 * 2. Cancella spot pending/rejected
 * 3. Anonimizza/elimina tutti i dati personali
 * 4. Rimuovi da MailerLite prima delle modifiche ai dati
 * 5. Solo se tutti gli step precedenti OK → elimina Auth user
 *
 * Ogni step critico controlla { error }. Se uno fallisce, l'utente Auth
 * NON viene eliminato per evitare cancellazioni parziali pericolose.
 */
export async function DELETE(req: NextRequest) {
  try {
    /* ── Auth ─────────────────────────────────────────────── */
    const authHeader = req.headers.get('authorization');
    if (!authHeader)
      return NextResponse.json({ ok: false, error: 'Non autenticato' }, { status: 401 });

    const token = authHeader.replace('Bearer ', '');
    const { data: { user } } = await (await supabaseServer()).auth.getUser(token);
    if (!user)
      return NextResponse.json({ ok: false, error: 'Sessione scaduta' }, { status: 401 });

    const sb = supabaseAdmin();
    const uid = user.id;
    const email = user.email;

    /**
     * Helper: esegue una query Supabase e lancia se errore.
     * Il label e solo per log server — la risposta al client resta generica.
     */
    async function step<T>(
      label: string,
      query: PromiseLike<{ error: { message: string } | null; data: T }>,
    ): Promise<T> {
      const { data, error } = await query;
      if (error) {
        console.error(`[user/delete] step "${label}" failed:`, error.message);
        throw new StepError(label, error.message);
      }
      return data;
    }

    // Withdraw before deleting any account data: pending signup jobs and older
    // confirmation links must never recreate a mailing subscription afterwards.
    if (email && newsletterPreferencesEnabled()) {
      const synced = await chooseNewsletter(email, false, 'account_delete');
      if (!synced) return NextResponse.json({ok:false,error:'La revoca newsletter è salvata ma ancora in attesa. Riprova la cancellazione tra qualche minuto.'},{status:503});
    }
    if (email && process.env.MAILERLITE_API_KEY) {
      const removal = await fetch(`https://connect.mailerlite.com/api/subscribers/${encodeURIComponent(email)}`, {
        method:'DELETE',headers:{Authorization:`Bearer ${process.env.MAILERLITE_API_KEY}`},signal:AbortSignal.timeout(5000),
      });
      if (!removal.ok && removal.status !== 404) return NextResponse.json({ok:false,error:'Non riesco a completare la rimozione da MailerLite. L’account non è stato eliminato; riprova.'},{status:503});
    }

    /* ═══════════════════════════════════════════════════════
       FASE 1 — Anonimizza contenuti pubblici
       (spot approvati, foto, commenti, status, events, news)
       ═══════════════════════════════════════════════════════ */

    /* Le foto inviate insieme allo spot non hanno uploaded_by: si trovano solo
       passando dagli spot, quindi prima di scollegarli. */
    const ownSpots = await step('read-own-spots',
      sb.from('spots').select('id').eq('submitted_by_user_id', uid)
    ) as { id: string }[] | null;
    if (ownSpots?.length) {
      await step('anonymize-spot-photos',
        sb.from('spot_photos')
          .update({ credit_name: 'Community Lokals Maps' })
          .in('spot_id', ownSpots.map(spot => spot.id))
          .is('uploaded_by', null)
      );
    }

    // Spot approvati: restano sulla mappa come "Community Lokals Maps". Compresi quelli
    // tornati in attesa per una modifica del proprietario (approved_at c'e').
    await step('anonymize-approved-spots',
      sb.from('spots')
        .update({ submitted_by_user_id: null, submitted_by_username: 'Community Lokals Maps' })
        .eq('submitted_by_user_id', uid)
        .or('status.eq.approved,approved_at.not.is.null')
    );

    // Spot pending/rejected: cancella (non ancora pubblici)
    await step('delete-pending-spots',
      sb.from('spots')
        .delete()
        .eq('submitted_by_user_id', uid)
        .neq('status', 'approved')
        .is('approved_at', null)
    );

    // Foto: anonimizza credit (le foto restano sugli spot). contribution_id va
    // staccato: la FK blocca la cancellazione di spot_contributions piu' sotto.
    await step('anonymize-photos',
      sb.from('spot_photos')
        .update({ uploaded_by: null, credit_name: 'Community Lokals Maps', contribution_id: null })
        .eq('uploaded_by', uid)
    );

    // Status updates: scollega utente
    await step('anonymize-status-updates',
      sb.from('spot_status_updates')
        .update({ user_id: null, contribution_id: null })
        .eq('user_id', uid)
    );

    // Commenti: anonimizza (non cancellare — romperebbe thread)
    await step('anonymize-comments',
      sb.from('comments')
        .update({ user_id: null, username: '[eliminato]' })
        .eq('user_id', uid)
    );

    // Events: anonimizza
    await step('anonymize-events',
      sb.from('events')
        .update({ submitted_by_user_id: null, submitted_by_username: 'Community Lokals Maps' })
        .eq('submitted_by_user_id', uid)
    );

    // News: anonimizza
    await step('anonymize-news',
      sb.from('news')
        .update({ submitted_by_user_id: null, submitted_by_username: 'Community Lokals Maps' })
        .eq('submitted_by_user_id', uid)
    );

    /* ═══════════════════════════════════════════════════════
       FASE 2 — Elimina dati personali
       (like, rating, preferiti, contributi, XP, profilo)
       ═══════════════════════════════════════════════════════ */

    // Nome (e posizione) lasciati agli eventi: la FK li scollega, non li cancella.
    await step('delete-event-rsvps',
      sb.from('event_rsvps').delete().eq('user_id', uid)
    );

    await step('delete-event-presence',
      sb.from('event_live_presence').delete().eq('user_id', uid)
    );

    await step('delete-comment-likes',
      sb.from('comment_likes').delete().eq('user_id', uid)
    );

    await step('delete-spot-likes',
      sb.from('spot_likes').delete().eq('user_id', uid)
    );

    await step('delete-spot-ratings',
      sb.from('spot_ratings').delete().eq('user_id', uid)
    );

    await step('delete-favorites',
      sb.from('spot_favorites').delete().eq('user_id', uid)
    );

    await step('delete-point-events',
      sb.from('point_events').delete().eq('user_id', uid)
    );

    await step('delete-user-stats',
      sb.from('user_stats').delete().eq('user_id', uid)
    );

    await step('delete-contributions',
      sb.from('spot_contributions').delete().eq('user_id', uid)
    );

    await step('delete-notifications',
      sb.from('notifications').delete().eq('user_id', uid)
    );

    await step('delete-user-badges',
      sb.from('user_badges').delete().eq('user_id', uid)
    );

    await step('delete-profile',
      sb.from('profiles').delete().eq('id', uid)
    );

    /* ═══════════════════════════════════════════════════════
       FASE 4 — Elimina Auth user (solo se tutto OK sopra)
       ═══════════════════════════════════════════════════════ */

    const { error: authError } = await sb.auth.admin.deleteUser(uid);
    if (authError) {
      console.error('[user/delete] deleteUser failed:', authError.message);
      return NextResponse.json(
        { ok: false, error: 'Errore durante l\'eliminazione. Riprova o contattaci.' },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof StepError) {
      // Auth user remains; previous successful steps may already have changed data.
      return NextResponse.json(
        { ok: false, error: 'Errore durante l\'eliminazione. Riprova o contattaci.' },
        { status: 500 },
      );
    }
    const message = err instanceof Error ? err.message : 'Errore interno';
    console.error('[user/delete] unexpected error:', message);
    return NextResponse.json(
      { ok: false, error: 'Errore durante l\'eliminazione. Riprova o contattaci.' },
      { status: 500 },
    );
  }
}

/** Errore interno per step falliti — contiene label per log server */
class StepError extends Error {
  constructor(public readonly label: string, dbMessage: string) {
    super(`Step "${label}" failed: ${dbMessage}`);
    this.name = 'StepError';
  }
}
