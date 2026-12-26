import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase';
import { reportedPath, REPORT_REASONS } from '@/lib/report';
import { sendReportNotification, sendReportReceipt } from '@/lib/email';

/* Segnalazione di un contenuto (art. 16 DSA): dove si trova, perche' viola le
   regole o la legge, contatto e dichiarazione di buona fede. Nome ed email
   restano facoltativi: chi segnala una cosa grave non deve per forza esporsi. */
const Schema = z.object({
  url:            z.string().trim().min(1).max(500),
  reason:         z.enum(REPORT_REASONS),
  details:        z.string().trim().min(10).max(2000),
  reporter_name:  z.string().trim().max(100).optional(),
  reporter_email: z.string().trim().email().max(254).optional(),
  good_faith:     z.literal(true),
});

const failed = () => NextResponse.json({ ok: false, error: 'Segnalazione non salvata. Riprova o scrivimi per email.' }, { status: 500 });

export async function POST(req: NextRequest) {
  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Controlla i campi obbligatori.' }, { status: 422 });
  const report = parsed.data;

  const path = reportedPath(report.url, req.nextUrl.host);
  if (!path) return NextResponse.json({ ok: false, error: 'Il link deve essere di una pagina di Lokals Maps.' }, { status: 422 });

  const supabase = supabaseAdmin();
  let spotId: string | null = null;
  const slug = path.match(/^\/map\/spot\/([^/]+)$/)?.[1];
  if (slug) {
    const { data, error } = await supabase.from('spots').select('id').eq('slug', decodeURIComponent(slug)).maybeSingle();
    if (error) return failed();
    spotId = data?.id ?? null;
  }

  const details = `Pagina: ${path}\nNome: ${report.reporter_name || 'non indicato'}\n\n${report.details}`;
  const { error } = await supabase.from('flags').insert({
    spot_id: spotId, reason: report.reason, details, reporter_email: report.reporter_email || null,
  });
  if (error) { console.error('[flag] DB error:', error.message); return failed(); }

  // Attese: su serverless una promise lasciata indietro si perde. La segnalazione e' gia' salvata.
  const mails = await Promise.allSettled([
    sendReportNotification({ reason: report.reason, details }),
    report.reporter_email ? sendReportReceipt(report.reporter_email) : Promise.resolve(),
  ]);
  for (const mail of mails) if (mail.status === 'rejected') console.error('[flag] email non inviata');

  return NextResponse.json({ ok: true }, { status: 201 });
}
