import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { sendReportOutcome } from '@/lib/email';
import { readReason } from '@/lib/moderation-notice';
import { supabaseAdmin } from '@/lib/supabase';
import { UUID_RE } from '@/lib/validation';

/** POST: chiude una segnalazione e spiega l'esito a chi l'ha fatta. */
export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false, error: 'Non autorizzato' }, { status: 401 });
  const { id, outcome: rawOutcome } = await req.json().catch(() => ({}));
  if (!UUID_RE.test(String(id))) return NextResponse.json({ ok: false, error: 'ID non valido' }, { status: 400 });
  const outcome = readReason(rawOutcome);
  if (!outcome) return NextResponse.json({ ok: false, error: 'Scrivi cosa hai deciso e perché.' }, { status: 400 });

  const { data, error } = await supabaseAdmin().from('flags').update({ resolved: true })
    .eq('id', id).eq('resolved', false).select('reporter_email');
  if (error) return NextResponse.json({ ok: false, error: 'Aggiornamento non riuscito. Riprova.' }, { status: 500 });
  if (!data?.length) return NextResponse.json({ ok: false, error: 'Segnalazione già chiusa. Ricarica la pagina.' }, { status: 409 });

  const email = data[0].reporter_email;
  if (!email) return NextResponse.json({ ok: true });
  try { await sendReportOutcome(email, outcome); return NextResponse.json({ ok: true }); }
  catch { return NextResponse.json({ ok: true, warning: `Chiusa, ma l’email non è partita. Scrivi tu a ${email}.` }); }
}
