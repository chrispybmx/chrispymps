import { APP_CONFIG } from '@/lib/constants';
import { miniatura } from '@/lib/immagini';
import type { Metadata } from 'next';
import Link from 'next/link';
import MapIcon from '@/components/MapIcon';
import SecondaryPage from '@/components/SecondaryPage';
import styles from '@/components/SecondaryPage.module.css';
import { ScriviPostBtn } from '@/components/CommunityActions';
import { supabaseServer } from '@/lib/supabase';

export const metadata: Metadata = {
  title: 'News BMX Italia: spot e community',
  description: 'Ultime notizie, aggiornamenti spot, nuovi skatepark e contenuti dalla community BMX italiana su RideLokals.',
  alternates: { canonical: 'https://maps.chrispybmx.com/news' },
  keywords: ['news BMX Italia', 'aggiornamenti skatepark', 'community BMX', 'nuovi spot BMX'],
  openGraph: {
    title: 'News BMX | RideLokals',
    description: 'Ultime notizie dalla community BMX italiana.',
    url: 'https://maps.chrispybmx.com/news',
    siteName: 'RideLokals',
    locale: 'it_IT',
    type: 'website',
    images: [{ url: '/opengraph-image', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image', site: '@chrispy_bmx', title: 'News BMX | RideLokals' },
};

export const dynamic = 'force-dynamic';

interface NewsItem {
  id: string;
  slug: string;
  title: string;
  excerpt?: string;
  cover_url?: string;
  tags?: string;
  published_at?: string;
  created_at: string;
  submitted_by_username?: string;
}

async function getNews(): Promise<NewsItem[]> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('news')
    .select('id, slug, title, excerpt, cover_url, tags, published_at, created_at, submitted_by_username')
    .eq('status', 'published')
    .or('post_type.is.null,post_type.eq.post')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[news/page] Supabase error:', error.message);
    throw new Error('Could not load news');
  }

  return (data ?? []) as NewsItem[];
}

export default async function NewsPage() {
  const news = await getNews();

  return (
    <SecondaryPage title="Community" intro="Notizie, racconti e video scritti dai rider." action={<ScriviPostBtn />}>
      {news.length === 0 ? (
        <div className={styles.empty}>
          <h2>Nessun post pubblicato</h2>
          <p>Racconta una sessione, una jam o uno spot: il primo post può essere il tuo.</p>
        </div>
      ) : (
        <ul className={styles.list}>{news.map(item => <li key={item.id}><NewsRow item={item} /></li>)}</ul>
      )}
    </SecondaryPage>
  );
}

/** Copertina da lista: quelle in public/newsletter passano da Next, le altre dal nostro storage. */
function newsThumb(url: string): string | undefined {
  const local = `${APP_CONFIG.url}/newsletter/`;
  if (url.startsWith(local)) return `/_next/image?url=${encodeURIComponent(url.slice(APP_CONFIG.url.length))}&w=256&q=75`;
  return miniatura(url, 256);
}

function NewsRow({ item }: { item: NewsItem }) {
  const date = item.published_at
    ? new Date(item.published_at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Rome' })
    : '';
  // Le newsletter le pubblica ChrispyBot: la firma si mostra solo per i rider veri.
  const author = item.submitted_by_username !== 'ChrispyBot' && item.submitted_by_username;
  const tags = item.tags?.split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 2).map(tag => `#${tag}`) ?? [];

  return (
    <Link href={`/news/${item.slug}`} className={styles.row}>
      <span className={styles.thumb}>
        {item.cover_url ? <img src={newsThumb(item.cover_url)} alt="" loading="lazy" /> : <MapIcon name="news" size={24} />}
      </span>
      <span className={styles.rowBody}>
        <span className={styles.rowTitle}>{item.title}</span>
        <span className={styles.rowMeta}>{[author && `@${author}`, date, ...tags].filter(Boolean).join(' · ')}</span>
      </span>
    </Link>
  );
}
