import { NextResponse } from 'next/server';
import { PUBLIC_EVENT_COLUMNS } from '@/lib/events';
import { supabaseServer } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = await supabaseServer();

    /* Restituisce TUTTI gli eventi pubblicati (passati e futuri) così il
       calendario mostra i pallini su tutti i mesi con eventi */
    const { data, error } = await supabase
      .from('events')
      .select(`${PUBLIC_EVENT_COLUMNS}, spot:spots(name, slug)`)
      .eq('status', 'published')
      .order('event_date', { ascending: true });

    if (error) {
      console.error('[api/events] Supabase error:', error.message);
      return NextResponse.json({ ok: false, error: 'Eventi non disponibili', data: [] }, { status: 500 });
    }

    return NextResponse.json({ ok: true, data: data ?? [] });
  } catch (err) {
    console.error('[api/events] Unexpected error:', err);
    return NextResponse.json({ ok: false, error: 'Eventi non disponibili', data: [] }, { status: 500 });
  }
}
