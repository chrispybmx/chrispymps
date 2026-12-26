import type { Metadata } from 'next';
import { cache } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import SecondaryPage from '@/components/SecondaryPage';
import page from '@/components/SecondaryPage.module.css';
import { APP_CONFIG, CITTA_ITALIANE } from '@/lib/constants';
import { miniatura } from '@/lib/immagini';
import { safeJsonLd } from '@/lib/json-ld';
import { publicSpotPhotos } from '@/lib/public-spot-photos';
import { citySlug, CITY_SLUG_RE } from '@/lib/slugify';
import { SPOT_PAGES, type SpotPage } from '@/lib/spot-pages';
import { supabasePublic } from '@/lib/supabase';

interface Props { params: Promise<{ tipo: string }> }
interface Row { slug: string; name: string; city: string | null; cover?: string }

const getSpots = cache(async (current: SpotPage): Promise<Row[]> => {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabasePublic().from('spots')
      .select('slug, name, city, spot_photos(url, position, moderation_status)')
      .eq('status', 'approved').in('type', [...current.types]).order('id').range(offset, offset + 999);
    if (error) throw new Error('Could not load spots by type');
    for (const spot of data ?? []) rows.push({ slug: spot.slug, name: spot.name, city: spot.city, cover: publicSpotPhotos(spot.spot_photos)[0]?.url });
    if ((data?.length ?? 0) < 1000) return rows;
  }
});

function findPage(slug: string): SpotPage {
  const current = SPOT_PAGES.find(item => item.slug === slug);
  if (!current) notFound();
  return current;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const current = findPage((await props.params).tipo);
  const spots = await getSpots(current);
  const url = `${APP_CONFIG.url}/spot/${current.slug}`;
  const { title, description } = current;
  const images = [{ url: '/opengraph-image', width: 1200, height: 630 }];
  return {
    title: { absolute: title }, description, alternates: { canonical: url },
    ...(spots.length ? {} : { robots: { index: false, follow: true } }),
    openGraph: { title, description, url, siteName: APP_CONFIG.siteName, locale: 'it_IT', type: 'website', images },
    twitter: { card: 'summary_large_image', site: '@chrispy_bmx', title, description, images: ['/opengraph-image'] },
  };
}

export default async function SpotTypePage(props: Props) {
  const current = findPage((await props.params).tipo);
  const spots = await getSpots(current);
  const url = `${APP_CONFIG.url}/spot/${current.slug}`;

  const cities = new Map<string, { label: string; spots: Row[] }>();
  for (const spot of spots) {
    const slug = spot.city ? citySlug(spot.city) : '';
    const label = CITTA_ITALIANE.find(city => city.value === slug)?.label ?? spot.city ?? 'Altri posti';
    const group = cities.get(slug) ?? { label, spots: [] };
    group.spots.push(spot);
    cities.set(slug, group);
  }
  const groups = [...cities].sort(([, a], [, b]) => a.label.localeCompare(b.label, 'it'));
  const ordered = groups.flatMap(([, group]) => group.spots);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Mappa', item: APP_CONFIG.url },
        { '@type': 'ListItem', position: 2, name: current.heading, item: url },
      ],
    },
    {
      '@type': 'CollectionPage', '@id': `${url}#webpage`, url, name: current.heading,
      isPartOf: { '@id': `${APP_CONFIG.url}/#website` },
      mainEntity: {
        '@type': 'ItemList', numberOfItems: ordered.length,
        itemListElement: ordered.map((spot, index) => ({
          '@type': 'ListItem', position: index + 1, name: spot.name,
          url: `${APP_CONFIG.url}/map/spot/${encodeURIComponent(spot.slug)}`,
        })),
      },
    },
    ],
  };

  return (
    <SecondaryPage title={current.heading} intro={`${current.intro} ${spots.length} ${spots.length === 1 ? 'spot pubblicato' : 'spot pubblicati'}.`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

      {groups.map(([slug, group]) => (
        <section key={slug || 'altri'} className={page.section}>
          <div className={page.sectionHeading}>
            <h2 style={{ margin: 0, font: 'inherit' }}>
              {CITY_SLUG_RE.test(slug) ? <Link href={`/map/${slug}`} style={{ color: 'inherit' }}>{group.label}</Link> : group.label}
            </h2>
          </div>
          <ul className={page.list}>
            {group.spots.map(spot => (
              <li key={spot.slug}>
                <Link href={`/map/spot/${encodeURIComponent(spot.slug)}`} className={page.row}>
                  <span className={page.thumb}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {spot.cover && <img src={miniatura(spot.cover, 160)} alt={`${spot.name}${spot.city ? `, ${spot.city}` : ''}`} width={64} height={64} loading="lazy" />}
                  </span>
                  <span className={page.rowBody}><span className={page.rowTitle}>{spot.name}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <nav aria-label="Altri tipi di spot" className={page.section} style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 20px' }}>
        {SPOT_PAGES.filter(item => item.slug !== current.slug).map(item => (
          <Link key={item.slug} href={`/spot/${item.slug}`} className={page.back}>{item.label}</Link>
        ))}
        <Link href="/skate-maps" className={page.back}>Tutte le città</Link>
        <Link href="/?add=1" className={page.back}>Aggiungi uno spot</Link>
      </nav>
    </SecondaryPage>
  );
}
