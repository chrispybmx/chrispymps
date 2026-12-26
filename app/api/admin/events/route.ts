import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { notifyModeration, readReason, REASON_REQUIRED } from '@/lib/moderation-notice';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET() {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false, error: 'Non autorizzato' }, { status: 401 });
  try {
    // Try with spot join (requires spot_id FK)
    let result = await supabaseAdmin()
      .from('events')
      .select('*, spot:spots(name, slug)')
      .order('event_date', { ascending: true });

    if (result.error) {
      // Fallback without join
      result = await supabaseAdmin()
        .from('events')
        .select('*')
        .order('event_date', { ascending: true });
    }

    if (result.error) throw result.error;
    return NextResponse.json({ ok: true, data: result.data ?? [] });
  } catch { return NextResponse.json({ ok: false, error: 'Lettura non riuscita' }, { status: 500 }); }
}

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false, error: 'Non autorizzato' }, { status: 401 });
  const body = await req.json();
  const supabase = supabaseAdmin();

  const fields: Record<string, unknown> = {
    title:       body.title,
    description: body.description,
    location:    body.location,
    city:        body.city,
    event_date:  body.event_date,
    cover_url:   body.cover_url  || null,
    link_url:    body.link_url   || null,
    status:      body.status     ?? 'published',
    spot_id:     body.spot_id    || null,
  };
  fields.moderation_status = fields.status === 'published' ? 'published' : 'pending';
  // Include moderation_status if provided (for approving user submissions)
  if (body.moderation_status) fields.moderation_status = body.moderation_status;

  if (body.id) {
    // UPDATE
    // Data corretta a mano: da qui in poi lo scraper non la tocca piu'.
    const { data: before, error: readError } = await supabase.from('events').select('event_date, source_aggregator').eq('id', body.id).maybeSingle();
    if (readError) return NextResponse.json({ ok: false, error: 'Lettura non riuscita. Riprova.' }, { status: 500 });
    if (before?.source_aggregator && before.event_date?.slice(0, 10) !== String(body.event_date).slice(0, 10)) fields.source_aggregator = 'manual';
    const { error } = await supabase.from('events').update(fields).eq('id', body.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  } else {
    // CREATE
    const { error } = await supabase.from('events').insert(fields);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

/** Pubblica o scarta con un tocco gli eventi in attesa trovati dallo scraper. */
export async function PATCH(req: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false, error: 'Non autorizzato' }, { status: 401 });
  const { id, action } = await req.json().catch(() => ({}));
  if (typeof id !== 'string' || (action !== 'approve' && action !== 'reject')) return NextResponse.json({ ok: false, error: 'Richiesta non valida' }, { status: 400 });
  const fields = action === 'approve'
    ? { status: 'published', moderation_status: 'published' }
    : { status: 'draft', moderation_status: 'rejected' };
  const { data, error } = await supabaseAdmin().from('events').update(fields)
    .eq('id', id).eq('moderation_status', 'pending').not('source_aggregator', 'is', null).select('id');
  if (error) return NextResponse.json({ ok: false, error: 'Aggiornamento non riuscito. Riprova.' }, { status: 500 });
  if (!data?.length) return NextResponse.json({ ok: false, error: 'Evento già deciso. Ricarica la dashboard.' }, { status: 409 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false, error: 'Non autorizzato' }, { status: 401 });
  const { id, reason: rawReason } = await req.json();
  const sb = supabaseAdmin();
  const { data: item, error: readError } = await sb.from('events').select('title, submitted_by_user_id, scraped_at').eq('id', id).maybeSingle();
  if (readError) return NextResponse.json({ ok: false, error: 'Lettura non riuscita. Riprova.' }, { status: 500 });
  const reason = readReason(rawReason);
  if (item?.submitted_by_user_id && !reason) return NextResponse.json({ ok: false, error: REASON_REQUIRED }, { status: 400 });
  // Un evento trovato dallo scraper resta come «rifiutato»: cancellato davvero, tornerebbe lunedi'.
  const { error } = item?.scraped_at
    ? await sb.from('events').update({ status: 'draft', moderation_status: 'rejected' }).eq('id', id)
    : await sb.from('events').delete().eq('id', id);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const warning = item?.submitted_by_user_id && reason ? await notifyModeration(sb, {
    userId: item.submitted_by_user_id, item: `Evento «${item.title}»`, decision: 'rimosso', reason,
  }) : null;
  return NextResponse.json({ ok: true, ...(warning ? { warning } : {}) });
}
