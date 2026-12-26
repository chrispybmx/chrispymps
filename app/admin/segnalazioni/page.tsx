import Link from 'next/link';
import { redirect } from 'next/navigation';
import { unstable_noStore as noStore } from 'next/cache';
import { isAdminAuthenticated } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase';
import styles from '../session-reports/reports.module.css';
import CloseReport from './CloseReport';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Segnalazioni · Lokals Maps', robots: { index: false, follow: false } };

interface Flag { id: string; reason: string; details: string | null; reporter_email: string | null; resolved: boolean | null; created_at: string }

const when = (iso: string) => new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Rome' }).format(new Date(iso));

export default async function SegnalazioniPage() {
  if (!(await isAdminAuthenticated())) redirect('/admin/login');
  noStore();
  const { data, error } = await supabaseAdmin().from('flags')
    .select('id, reason, details, reporter_email, resolved, created_at')
    .order('resolved', { ascending: true }).order('created_at', { ascending: false }).limit(100);
  const flags = (data ?? []) as Flag[];

  return <main className={styles.page}>
    <header className={styles.header}><div><Link href="/admin" prefetch={false}>← Pannello admin</Link><span>Lokals Maps</span></div></header>
    <div className={styles.content}>
      <div className={styles.intro}>
        <h1>Segnalazioni</h1>
        <p>Togli il contenuto dal pannello, se serve. Poi scrivi qui cosa hai deciso: arriva per email a chi ha segnalato.</p>
      </div>
      {error ? <p className={styles.notice} role="alert">Non riesco a caricare le segnalazioni. Ricarica la pagina.</p>
        : flags.length === 0 ? <p className={styles.notice}>Nessuna segnalazione.</p>
        : flags.map(flag => {
          const path = flag.details?.match(/^Pagina: (\/\S*)/)?.[1];
          return <article key={flag.id} className={styles.report}>
            <div className={styles.reportTop}>
              <p className={styles.people}>{flag.reason}</p>
              <time dateTime={flag.created_at}>{when(flag.created_at)}</time>
            </div>
            {flag.details && <p className={styles.reason}>{flag.details}</p>}
            <div className={styles.context}>
              {path && <p><a href={path} target="_blank" rel="noopener">Apri la pagina segnalata</a></p>}
              <p>{flag.reporter_email ?? 'Nessuna email lasciata'}</p>
            </div>
            {flag.resolved ? <p className={styles.muted}>Chiusa</p> : <CloseReport id={flag.id} hasEmail={!!flag.reporter_email} />}
          </article>;
        })}
    </div>
  </main>;
}
