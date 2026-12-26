import { APP_CONFIG } from '@/lib/constants';
import type { Metadata } from 'next';
import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase';
import SecondaryPage from '@/components/SecondaryPage';
import styles from '@/components/SecondaryPage.module.css';
import { CercaSpotBtn } from '@/components/CommunityActions';

export const metadata: Metadata = {
  title: 'Cerca Spot BMX, Skatepark e Street Spot',
  description: 'Chiedi alla community BMX italiana di aiutarti a trovare lo spot perfetto nella tua zona. Ledge, rail, park, bowl: qualcuno lo conosce.',
  alternates: { canonical: `${APP_CONFIG.url}/cerca-spot` },
  openGraph: {
    title: 'Cerca spot | Lokals Maps',
    description: 'La community ti aiuta a trovare spot BMX nella tua zona.',
    url: `${APP_CONFIG.url}/cerca-spot`,
    siteName: 'Lokals Maps',
    locale: 'it_IT',
    type: 'website',
    images: [{ url: '/opengraph-image', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image', site: '@chrispy_bmx', title: 'Cerca spot | Lokals Maps' },
};

export const dynamic = 'force-dynamic';

interface RequestItem {
  id: string;
  slug: string;
  title: string;
  excerpt?: string;
  request_city?: string;
  request_resolved?: boolean;
  published_at?: string;
  created_at: string;
  submitted_by_username?: string;
  tags?: string;
}

async function getRequests(): Promise<RequestItem[]> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('news')
    .select('id, slug, title, excerpt, request_city, request_resolved, published_at, created_at, submitted_by_username, tags')
    .eq('status', 'published')
    .eq('post_type', 'request')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[cerca-spot] Supabase error:', error.message);
    throw new Error('Could not load spot requests');
  }

  return (data ?? []) as RequestItem[];
}

export default async function CercaSpotPage() {
  const requests = await getRequests();

  const open = requests.filter(r => !r.request_resolved);
  const resolved = requests.filter(r => r.request_resolved);

  return (
    <SecondaryPage title="Cerca spot" intro="Descrivi cosa cerchi e dove. Chi conosce la zona ti risponde, o aggiunge lo spot alla mappa." action={<CercaSpotBtn />}>
      <RequestList title="Richieste aperte" items={open} />
      <RequestList title="Risolte" items={resolved} />
      {requests.length === 0 && (
        <div className={styles.empty}>
          <h2>Nessuna richiesta aperta</h2>
          <p>Scrivi che tipo di spot ti serve e in che zona.</p>
        </div>
      )}
    </SecondaryPage>
  );
}

function RequestList({ title, items }: { title: string; items: RequestItem[] }) {
  if (items.length === 0) return null;
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionHeading}>{title}<span>{items.length}</span></h2>
      <ul className={styles.list}>
        {items.map(item => {
          const date = item.published_at
            ? new Date(item.published_at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Rome' })
            : '';
          return (
            <li key={item.id}>
              <Link href={`/news/${item.slug}`} className={styles.row}>
                <span className={styles.rowBody}>
                  <span className={styles.rowTitle}>{item.title}</span>
                  <span className={styles.rowMeta}>{[item.request_city, item.submitted_by_username && `@${item.submitted_by_username}`, date].filter(Boolean).join(' · ')}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
