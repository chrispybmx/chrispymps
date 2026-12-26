import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { UUID_RE } from '@/lib/validation';
import { JAM_ROMA, getJamState } from '@/lib/jamroma';
import { publicPresenceKey } from '@/lib/jamroma-presence-key';

const SLUG = JAM_ROMA.slug;

/** Tre decimali, circa 100 metri: si capisce in che zona gira un rider, non
    dove si trova esattamente. La posizione la vede chiunque apra la pagina. */
function approximate(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** GET — rider online (last_seen_at negli ultimi 5 minuti) */
export async function GET() {
  const sb = supabaseAdmin();
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

  const { data, error } = await sb
    .from('event_live_presence')
    .select('id, display_name, lat, lon, last_seen_at')
    .eq('event_slug', SLUG)
    .eq('sharing_enabled', true)
    .gte('last_seen_at', fiveMinAgo);

  // Resiliente a tabella non ancora creata
  if (error) return NextResponse.json({ ok: true, count: 0, riders: [] });

  return NextResponse.json({
    ok: true,
    count: data?.length ?? 0,
    riders: (data ?? []).map(({ id, ...rider }) => ({ ...rider, lat: approximate(rider.lat), lon: approximate(rider.lon), id: publicPresenceKey(id) })),
  });
}

/** POST — aggiorna posizione live */
export async function POST(req: NextRequest) {
  // Evento finito: nessuna posizione va piu' raccolta.
  if (getJamState() === 'after') {
    return NextResponse.json({ ok: false, error: 'La jam è finita' }, { status: 410 });
  }
  const sb = supabaseAdmin();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Body non valido' }, { status: 400 });
  }

  const lat = Number(body.lat);
  const lon = Number(body.lon);
  const sharingEnabled = body.sharing_enabled === true;

  if (!sharingEnabled) {
    return NextResponse.json({ ok: false, error: 'Consenso posizione richiesto' }, { status: 400 });
  }
  if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return NextResponse.json({ ok: false, error: 'Coordinate non valide' }, { status: 400 });
  }

  let userId: string | null = null;
  let displayName = '';

  // Auth opzionale
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) {
    const { data: { user } } = await sb.auth.getUser(auth.slice(7));
    if (user) {
      userId = user.id;
      const { data: profile } = await sb
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .single();
      displayName = profile?.username ?? user.email?.split('@')[0] ?? 'Rider';
    }
  }

  if (!userId) {
    displayName = String(body.display_name ?? '').replace(/<[^>]*>/g, '').trim().slice(0, 40);
    if (!displayName || displayName.length < 2) {
      return NextResponse.json({ ok: false, error: 'Inserisci il tuo nome' }, { status: 400 });
    }
  }

  const row = {
    event_slug: SLUG,
    user_id: userId,
    display_name: displayName,
    lat: approximate(lat),
    lon: approximate(lon),
    last_seen_at: new Date().toISOString(),
    sharing_enabled: true,
  };

  if (userId) {
    // Upsert per utente loggato
    const { error } = await sb
      .from('event_live_presence')
      .upsert(row, { onConflict: 'event_slug,user_id' });
    if (error) { console.error('[events/jamroma/presence]', error.message); return NextResponse.json({ ok: false, error: 'Servizio non disponibile. Riprova.' }, { status: 500 }); }
  } else {
    // Anonimo: inserisci (scade naturalmente dopo 2 min senza aggiornamento)
    const { data, error } = await sb
      .from('event_live_presence')
      .insert(row)
      .select('id')
      .single();
    if (error) { console.error('[events/jamroma/presence]', error.message); return NextResponse.json({ ok: false, error: 'Servizio non disponibile. Riprova.' }, { status: 500 }); }
    // L'id serve al client per togliersi dalla mappa quando preme Stop.
    return NextResponse.json({ ok: true, presenceId: data.id });
  }

  return NextResponse.json({ ok: true });
}

/** DELETE: il rider smette di condividere e sparisce subito dalla mappa.
    Loggato: si cancella la sua riga. Anonimo: serve l'id restituito dal POST. */
export async function DELETE(req: NextRequest) {
  const sb = supabaseAdmin();
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) {
    const { data: { user } } = await sb.auth.getUser(auth.slice(7));
    if (!user) return NextResponse.json({ ok: false, error: 'Token non valido' }, { status: 401 });
    const { error } = await sb.from('event_live_presence').delete().eq('event_slug', SLUG).eq('user_id', user.id);
    if (error) return NextResponse.json({ ok: false, error: 'Riprova' }, { status: 503 });
    return NextResponse.json({ ok: true });
  }
  const id = req.nextUrl.searchParams.get('id');
  if (!id || !UUID_RE.test(id)) return NextResponse.json({ ok: false, error: 'id non valido' }, { status: 400 });
  const { error } = await sb.from('event_live_presence').delete().eq('event_slug', SLUG).eq('id', id).is('user_id', null);
  if (error) return NextResponse.json({ ok: false, error: 'Riprova' }, { status: 503 });
  return NextResponse.json({ ok: true });
}
