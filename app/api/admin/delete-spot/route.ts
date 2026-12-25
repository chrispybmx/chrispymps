import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { isAdminAuthenticated } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase';
import { notifyModeration, readReason, REASON_REQUIRED } from '@/lib/moderation-notice';
import { UUID_RE } from '@/lib/validation';

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ ok: false, error: 'Non autorizzato' }, { status: 401 });
  }

  const { spot_id, reason: rawReason } = await req.json().catch(() => ({}));
  if (!spot_id || !UUID_RE.test(String(spot_id))) {
    return NextResponse.json({ ok: false, error: 'spot_id non valido' }, { status: 400 });
  }

  const supabase = supabaseAdmin();

  // 1. Recupera le foto per eliminarle dallo storage
  const { data: photos, error: photosError } = await supabase
    .from('spot_photos')
    .select('url')
    .eq('spot_id', spot_id);
  if (photosError) return NextResponse.json({ ok: false, error: 'Impossibile leggere le foto dello spot.' }, { status: 500 });

  const { data: spot, error: spotError } = await supabase.from('spots').select('name, submitted_by_user_id').eq('id', spot_id).maybeSingle();
  if (spotError) return NextResponse.json({ ok: false, error: 'Impossibile leggere lo spot.' }, { status: 500 });
  const reason = readReason(rawReason);
  if (spot?.submitted_by_user_id && !reason) return NextResponse.json({ ok: false, error: REASON_REQUIRED }, { status: 400 });

  // Do not remove files while a database constraint can still reject deletion.
  const { error } = await supabase.from('spots').delete().eq('id', spot_id);
  if (error) return NextResponse.json({ ok: false, error: 'Impossibile eliminare lo spot.' }, { status: 500 });

  // Niente pagina fantasma: pagine spot e città, home e sitemap si rigenerano.
  revalidatePath('/map', 'layout');
  revalidatePath('/');
  revalidatePath('/sitemap.xml');

  const mailWarning = spot?.submitted_by_user_id && reason ? await notifyModeration(supabase, {
    userId: spot.submitted_by_user_id, item: `Spot «${spot.name}»`, decision: 'rimosso', reason,
  }) : null;

  // 2. Elimina file dallo storage Supabase (se presenti)
  if (photos && photos.length > 0) {
    const paths = photos.map(p => {
      try {
        // url: https://xxx.supabase.co/storage/v1/object/public/spot-photos/path/to/file
        const url = new URL(p.url);
        const parts = url.pathname.split('/spot-photos/');
        const storagePath = parts[1];
        // Blocca path traversal e path vuoti
        if (!storagePath || storagePath.includes('..') || storagePath.startsWith('/')) return null;
        return storagePath;
      } catch {
        return null;
      }
    }).filter(Boolean) as string[];

    if (paths.length > 0) {
      try {
        const { error: storageError } = await supabase.storage.from('spot-photos').remove(paths);
        if (storageError) throw new Error('STORAGE_CLEANUP_FAILED');
      } catch {
        return NextResponse.json({ ok: true, warning: `Spot eliminato. Pulizia dei file fotografici da completare.${mailWarning ? ` Attenzione: ${mailWarning}.` : ''}`, cleanupPending: true });
      }
    }
  }

  return NextResponse.json({ ok: true, ...(mailWarning ? { warning: `Spot eliminato, ma: ${mailWarning}.` } : {}) });
}
