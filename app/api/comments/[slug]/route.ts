import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { UUID_RE } from '@/lib/validation';

interface Props { params: Promise<{ slug: string }> }

/* ── GET: leggi commenti per uno spot o una news ── */
export async function GET(req: NextRequest, props: Props) {
  const params = await props.params;
  const admin = supabaseAdmin();
  const isNews = req.nextUrl.searchParams.get('type') === 'news';

  if (isNews) {
    // Comments on news article
    const { data: news } = await admin
      .from('news')
      .select('id')
      .eq('slug', params.slug)
      .eq('status', 'published')
      .maybeSingle();

    if (!news) return NextResponse.json({ ok: false, error: 'Articolo non trovato' }, { status: 404 });

    const { data: comments, error } = await admin
      .from('comments')
      .select('id, username, text, created_at, parent_id, likes_count')
      .eq('news_id', news.id)
      .order('created_at', { ascending: true })
      .limit(200);

    if (error) return NextResponse.json({ ok: false, error: 'Errore lettura' }, { status: 500 });
    return NextResponse.json({ ok: true, data: comments ?? [], myLikes: [] });
  }

  // Comments on spot (default)
  const { data: spot } = await admin
    .from('spots')
    .select('id')
    .eq('slug', params.slug)
    .eq('status', 'approved')
    .maybeSingle();

  if (!spot) return NextResponse.json({ ok: false, error: 'Spot non trovato' }, { status: 404 });

  const { data: comments, error } = await admin
    .from('comments')
    .select('id, username, text, created_at, parent_id, likes_count')
    .eq('spot_id', spot.id)
    .order('created_at', { ascending: true })
    .limit(200);

  if (error) { console.error('[comments/[slug]]', error.message); return NextResponse.json({ ok: false, error: 'Servizio non disponibile. Riprova.' }, { status: 500 }); }

  // Se loggato, restituiamo anche i like dell'utente corrente
  let myLikes: string[] = [];
  const auth = req.headers.get('Authorization');
  if (auth?.startsWith('Bearer ')) {
    const token = auth.slice(7);
    const { data: { user } } = await admin.auth.getUser(token);
    if (user) {
      const ids = (comments ?? []).map(c => c.id);
      if (ids.length > 0) {
        const { data: likes } = await admin
          .from('comment_likes')
          .select('comment_id')
          .eq('user_id', user.id)
          .in('comment_id', ids);
        myLikes = (likes ?? []).map((l: { comment_id: string }) => l.comment_id);
      }
    }
  }

  return NextResponse.json({ ok: true, data: comments ?? [], myLikes });
}

/* ── POST: aggiungi commento / risposta (richiede auth) ── */
export async function POST(req: NextRequest, props: Props) {
  const params = await props.params;
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) {
    return NextResponse.json({ ok: false, error: 'Non autorizzato' }, { status: 401 });
  }
  const token = auth.slice(7);
  const admin = supabaseAdmin();

  const { data: { user }, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !user) {
    return NextResponse.json({ ok: false, error: 'Token non valido' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));

  // Strip HTML tags to prevent stored XSS
  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  const text    = rawText.replace(/<[^>]*>/g, '').trim();

  // Validate parent_id as UUID format
  const rawParent = typeof body.parent_id === 'string' ? body.parent_id.trim() : null;
  const parent_id = rawParent && UUID_RE.test(rawParent) ? rawParent : null;
  if (rawParent && !UUID_RE.test(rawParent)) {
    return NextResponse.json({ ok: false, error: 'parent_id non valido.' }, { status: 400 });
  }

  if (text.length < 2 || text.length > 500) {
    return NextResponse.json({ ok: false, error: 'Commento tra 2 e 500 caratteri.' }, { status: 400 });
  }

  // Support both spot comments and news comments
  const newsId = typeof body.news_id === 'string' ? body.news_id : null;

  let spot: { id: string; name: string; slug: string; submitted_by_user_id?: string } | null = null;

  if (newsId) {
    // Commenting on a news article
    const { data: news } = await admin
      .from('news')
      .select('id, title, slug')
      .eq('id', newsId)
      .eq('status', 'published')
      .maybeSingle();
    if (!news) return NextResponse.json({ ok: false, error: 'Articolo non trovato' }, { status: 404 });
    // Use news as "spot" for comment insertion (news_id column)
    spot = { id: news.id, name: news.title, slug: news.slug };
  } else {
    const { data: spotData } = await admin
      .from('spots')
      .select('id, name, slug, submitted_by_user_id')
      .eq('slug', params.slug)
      .eq('status', 'approved')
      .maybeSingle();
    if (!spotData) return NextResponse.json({ ok: false, error: 'Spot non trovato' }, { status: 404 });
    spot = spotData;
  }

  // Username di chi commenta
  const { data: profile } = await admin
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle();

  let username = profile?.username ?? (user.user_metadata?.username as string) ?? 'anonimo';
  if (typeof username !== 'string' || username.length === 0) username = 'anonimo';
  username = username.slice(0, 50);

  // Verifica che il parent esista e appartenga allo stesso spot
  let parentComment: { id: string; user_id: string; username: string } | null = null;
  if (parent_id) {
    const { data: parent } = await admin
      .from('comments')
      .select('id, spot_id, news_id, user_id, username')
      .eq('id', parent_id)
      .maybeSingle();
    if (!parent || (newsId ? parent.news_id : parent.spot_id) !== spot.id) {
      return NextResponse.json({ ok: false, error: 'Commento padre non trovato.' }, { status: 400 });
    }
    parentComment = parent;
  }

  // Inserisci commento / risposta
  const insertData: { news_id?: string; spot_id?: string; user_id: string; username: string; text: string; parent_id: string | null } = newsId
    ? { news_id: newsId, user_id: user.id, username, text, parent_id: parent_id || null }
    : { spot_id: spot!.id, user_id: user.id, username, text, parent_id: parent_id || null };

  const { data: comment, error: insertErr } = await admin
    .from('comments')
    .insert(insertData)
    .select('id, username, text, created_at, parent_id, likes_count')
    .single();

  if (insertErr) { console.error('[comments/[slug]]', insertErr.message); return NextResponse.json({ ok: false, error: 'Servizio non disponibile. Riprova.' }, { status: 500 }); }

  // Attesa: su serverless il container si congela dopo il return.
  const preview = text.length > 80 ? text.slice(0, 80) + '…' : text;

  if (parent_id && parentComment) {
    // Notifica all'autore del commento padre (risposta)
    if (parentComment.user_id && parentComment.user_id !== user.id) {
      const { error } = await admin.from('notifications').insert({
        user_id: parentComment.user_id,
        type:    'comment_reply',
        title:   `@${username} ha risposto al tuo commento`,
        body:    `"${preview}"`,
        spot_slug: newsId ? null : spot?.slug,
      });
      if (error) console.error('[comments] notification:', error.message);
    }
  } else {
    // Notifica al proprietario dello spot (commento principale)
    if (spot?.submitted_by_user_id && spot.submitted_by_user_id !== user.id) {
      const { error } = await admin.from('notifications').insert({
        user_id:   spot.submitted_by_user_id,
        type:      'comment_on_spot',
        title:     `Nuovo commento su "${spot.name}"`,
        body:      `@${username}: ${preview}`,
        spot_slug: spot.slug,
      });
      if (error) console.error('[comments] notification:', error.message);
    }
  }

  return NextResponse.json({ ok: true, data: comment }, { status: 201 });
}
