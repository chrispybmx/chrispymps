import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase';
import { isOwnUpload } from '@/lib/own-upload';
import { sendEventSubmissionNotification } from '@/lib/email';

/**
 * Helper: accetta "", null, undefined come "non fornito" e auto-prepend https://
 * se l'utente digita il dominio senza schema. Output: stringa URL valida o undefined.
 */
const optionalUrl = z
  .union([z.literal(''), z.string(), z.null(), z.undefined()])
  .transform((v) => {
    if (!v) return undefined;
    const t = String(v).trim();
    if (!t) return undefined;
    return /^https?:\/\//i.test(t) ? t : `https://${t}`;
  })
  .pipe(z.string().url().max(500).optional());

const Schema = z.object({
  title:        z.string().trim().min(3, 'Titolo troppo corto (min 3)').max(150),
  description:  z.string().trim().max(2000).optional(),
  location:     z.string().trim().max(200).optional(),
  city:         z.string().trim().max(60).optional(),
  event_date:   z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve essere YYYY-MM-DD'),
  link_url:     optionalUrl,
  cover_url:    optionalUrl,
  access_token: z.string().min(1, 'Sessione scaduta, rifai login'),
});

export async function POST(req: NextRequest) {
  const raw = await req.json().catch(() => null);
  if (!raw) {
    return NextResponse.json(
      { ok: false, error: 'Body JSON non valido.' },
      { status: 400 },
    );
  }

  const parsed = Schema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'campo'}: ${i.message}`)
      .join(' | ');
    console.error('[submit-event] validation failed:', issues);
    return NextResponse.json(
      { ok: false, error: `Dati non validi: ${issues}` },
      { status: 400 },
    );
  }
  const body = parsed.data;

  const sb = supabaseAdmin();

  const { data: { user }, error: authErr } = await sb.auth.getUser(body.access_token);
  if (authErr || !user) {
    return NextResponse.json({ ok: false, error: 'Non autenticato.' }, { status: 401 });
  }

  if (body.cover_url && !isOwnUpload(body.cover_url, 'events', user.id)) {
    return NextResponse.json({ ok: false, error: 'La locandina va caricata dal modulo.' }, { status: 400 });
  }

  const { data: profile } = await sb.from('profiles').select('username').eq('id', user.id).maybeSingle();
  const username = profile?.username ?? 'anonimo';

  const { data: inserted, error } = await sb
    .from('events')
    .insert({
      title: body.title,
      description: body.description || null,
      location: body.location || null,
      city: body.city || null,
      event_date: body.event_date,
      link_url: body.link_url || null,
      cover_url: body.cover_url || null,
      status: 'draft', // not visible until approved
      moderation_status: 'pending',
      submitted_by_user_id: user.id,
      submitted_by_username: username,
    })
    .select('id')
    .single();

  if (error || !inserted) {
    console.error('[submit-event] DB insert failed:', error);
    return NextResponse.json({ ok: false, error: 'Errore salvataggio.' }, { status: 500 });
  }

  // Notifica admin — AWAITED: su serverless il container si congela dopo il
  // return e una promise non attesa non completa, quindi questa mail (che
  // contiene i link di approva/rifiuta) non partiva e l'evento restava in coda
  // senza che nessuno lo sapesse. Un errore email non fa fallire la submit.
  try {
    await sendEventSubmissionNotification({
      eventId: inserted.id,
      title: body.title,
      description: body.description,
      location: body.location,
      city: body.city,
      eventDate: body.event_date,
      linkUrl: body.link_url,
      coverUrl: body.cover_url,
      contributorUsername: username,
      contributorEmail: user.email ?? '',
    });
  } catch (e) {
    console.error('[submit-event] admin notification failed:', e);
  }

  return NextResponse.json({
    ok: true,
    message: 'Evento inviato! Sarà visibile dopo l\'approvazione.',
  });
}
