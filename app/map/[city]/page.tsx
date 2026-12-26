import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase';
import { CITTA_ITALIANE, APP_CONFIG } from '@/lib/constants';
import type { Spot } from '@/lib/types';
import CityMapList from './CityMapList';
import page from '@/components/SecondaryPage.module.css';
import { cityCollectionData, cityHeading, inCity, pageTitle } from '@/lib/seo';
import { safeJsonLd } from '@/lib/json-ld';
import { citySlug, CITY_SLUG_RE } from '@/lib/slugify';
import { getApprovedCityNames } from '@/lib/spot-cities';
import { publicSpotPhotos } from '@/lib/public-spot-photos';
import { PUBLIC_SPOT_COLUMNS } from '@/lib/public-spot';

export const revalidate = 3600;

interface Props { params: Promise<{ city: string }> }

/** Label leggibile: lista curata italiana, altrimenti de-slug Title Case
    (world-wide: le città estere arrivano dai dati, non da una lista). */
function getCityLabel(slug: string, storedName?: string): string {
  const curated = CITTA_ITALIANE.find((c) => c.value === slug)?.label;
  if (curated) return curated;
  if (storedName && storedName !== slug) return storedName;
  return slug
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  // Check di esistenza QUI (oltre che nel componente) contro il soft-404: uno
  // slug inventato generava un <title> SEO dallo slug + canonical self-
  // referencing => doorway page indicizzabile su URL infinite. Con notFound()
  // qui viene servita la 404 page (noindex, nofollow, nessun canonical).
  //
  // NOTA VERIFICATA: questo NON porta lo status a 404 finché app/map/loading.tsx
  // esiste. Quel loading.tsx crea un Suspense boundary e Next flusha lo shell
  // con 200 prima che notFound() possa cambiare lo status — misurato su Next
  // 14.2.35: rimuovendo il loading.tsx la stessa route risponde 404, tenendolo
  // resta 200. Per il 404 vero serve spostare il fallback in un <Suspense>
  // interno alla pagina (dopo il check) invece del loading.tsx di segmento.
  if (!CITY_SLUG_RE.test(params.city)) notFound();
  const spots = await getCitySpots(params.city);
  const isCuratedCity = CITTA_ITALIANE.some((c) => c.value === params.city);
  if (!isCuratedCity && spots.length === 0) notFound();

  const cityLabel = getCityLabel(params.city, spots[0]?.city);
  const hasSpots = spots.length > 0;
  const title = hasSpots ? cityHeading(cityLabel, spots) : `Segnala il primo spot ${inCity(cityLabel)}`;
  const description = hasSpots
    ? `${spots.length} spot ${inCity(cityLabel)} per BMX, skate e scooter. Guarda foto, posizione sulla mappa e stato segnalato dai rider della zona.`
    : `Nessuno spot pubblicato ${inCity(cityLabel)}. Conosci un posto dove girare? Segnala il primo spot alla community.`;
  const url = `${APP_CONFIG.url}/map/${params.city}`;

  return {
    title: pageTitle(title),
    description,
    robots: { index: hasSpots, follow: true, googleBot: { index: hasSpots, follow: true } },
    alternates: { canonical: url },
    keywords: [
      `spot BMX ${cityLabel}`, `skatepark ${cityLabel}`, `park scooter ${cityLabel}`,
      `spot skate ${cityLabel}`, `dove fare BMX ${cityLabel}`, `skatepark vicino ${cityLabel}`,
      `bowl ${cityLabel}`, `street spot ${cityLabel}`, `park BMX ${cityLabel}`,
    ],
    openGraph: {
      title,
      description,
      url,
      images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: `Spot BMX e skatepark a ${cityLabel}` }],
    },
    twitter: {
      card:        'summary_large_image',
      site:        '@chrispy_bmx',
      title,
      description,
      images:      ['/opengraph-image'],
    },
  };
}

export async function generateStaticParams() {
  // Lista curata italiana (SEO storico) + città reali dai dati (world-wide)
  const params = new Map(CITTA_ITALIANE.map((c) => [c.value, { city: c.value }]));
  try {
    for (const name of await getApprovedCityNames()) {
      const slug = citySlug(name);
      if (CITY_SLUG_RE.test(slug) && !params.has(slug)) params.set(slug, { city: slug });
    }
  } catch { /* build resiliente: se il DB non risponde, restano le città curate */ }
  return Array.from(params.values());
}

/** cache(): la query gira una volta sola per richiesta, condivisa tra
    generateMetadata (dove sta il check di esistenza) e il componente. */
const getCitySpots = cache(async (slug: string): Promise<Spot[]> => {
  const names = (await getApprovedCityNames()).filter(name => citySlug(name) === slug);
  if (names.length === 0) return [];
  const supabase = await supabaseServer();
  // Resolve stored names first: accents and apostrophes cannot be reversed from a slug.
  const { data, error } = await supabase
    .from('spots')
    .select(`${PUBLIC_SPOT_COLUMNS},spot_photos(url, position, moderation_status)`)
    .eq('status', 'approved')
    .in('city', names)
    .order('approved_at', { ascending: false });
  if (error) throw new Error('Could not load city spots');
  return (data ?? []).map(spot => ({ ...spot, spot_photos: publicSpotPhotos(spot.spot_photos) })) as unknown as Spot[];
});

export default async function CityPage(props: Props) {
  const params = await props.params;
  if (!CITY_SLUG_RE.test(params.city)) notFound();
  const spots = await getCitySpots(params.city);
  const cityLabel = getCityLabel(params.city, spots[0]?.city);
  // Pagina valida se: città curata (SEO, anche a 0 spot) oppure ha spot reali (world-wide)
  const isCurated = CITTA_ITALIANE.some((c) => c.value === params.city);
  if (!isCurated && spots.length === 0) notFound();
  const url = `${APP_CONFIG.url}/map/${params.city}`;

  // JSON-LD: BreadcrumbList + CollectionPage con FAQ
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Mappa', item: APP_CONFIG.url },
      { '@type': 'ListItem', position: 2, name: `Spot BMX ${cityLabel}`, item: url },
    ],
  };

  const faqs = spots.length > 0 ? [
    [`Dove sono gli spot ${inCity(cityLabel)}?`, `La mappa mostra ${spots.length} spot ${spots.length === 1 ? 'pubblicato' : 'pubblicati'} dalla community ${inCity(cityLabel)}. Apri una scheda per consultare foto, coordinate e ultimo stato segnalato.`],
    ['Come raggiungo uno spot?', 'Nella scheda dello spot trovi il collegamento alle indicazioni stradali. Controlla anche le note di accesso e la data dell’ultima conferma.'],
  ] : [];
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(([name, text]) => ({
      '@type': 'Question', name,
      acceptedAnswer: { '@type': 'Answer', text },
    })),
  };

  const collectionJsonLd = spots.length > 0 ? cityCollectionData(cityLabel, url, spots) : null;

  return (
    <main className={page.page} style={{ paddingBottom: 48 }}>
      {/* JSON-LD */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }} />
      {faqs.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }} />}
      {collectionJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(collectionJsonLd) }} />
      )}

      <header style={{ padding: 'calc(env(safe-area-inset-top, 0px) + 12px) 20px 20px', borderBottom: '1px solid var(--gray-700)' }}>
        <Link href="/" className={page.back}>← Mappa</Link>
        <div className={page.heading} style={{ margin: '12px 0 0' }}>
          <div>
            <h1>{spots.length > 0 ? cityHeading(cityLabel, spots) : `Spot BMX ${inCity(cityLabel)}`}</h1>
            {spots.length > 0 && <p className={page.intro}>
              {spots.length} spot per BMX, skate e scooter, con foto, posizione e stato segnalati dalla community.
            </p>}
          </div>
        </div>
      </header>

      {/* Mappa + Lista interattiva */}
      {spots.length === 0 ? (
        <div className={page.empty} style={{ padding: '40px 20px' }}>
          <h2>Nessuno spot pubblicato</h2>
          <p>Ne conosci uno {inCity(cityLabel)}? Aggiungilo: lo controlliamo prima di pubblicarlo.</p>
          <Link href="/?add=1" className="btn-primary" style={{ textDecoration: 'none' }}>Aggiungi uno spot</Link>
        </div>
      ) : <CityMapList spots={spots} />}

      {/* Sezione FAQ testuale — aiuta Google a capire la pagina */}
      {faqs.length > 0 && <section style={{ maxWidth: 720, padding: '32px 20px 0' }}>
        <h2 className={page.sectionHeading}>Domande frequenti</h2>
        <dl style={{ margin: 0, lineHeight: 1.6 }}>
          {faqs.map(([q, a]) => (
            <div key={q} style={{ marginTop: 20 }}>
              <dt style={{ fontWeight: 600 }}>{q}</dt>
              <dd style={{ margin: '4px 0 0', color: 'var(--gray-400)' }}>{a}</dd>
            </div>
          ))}
        </dl>
      </section>}

      <nav aria-label="Altri spot" style={{ display: 'flex', flexWrap: 'wrap', gap: 20, padding: '32px 20px 0' }}>
        <Link href="/skate-maps" className={page.back}>Tutte le città</Link>
        <Link href="/spot/skatepark" className={page.back}>Skatepark e park BMX</Link>
        <Link href="/scopri" className={page.back}>Scopri gli spot</Link>
        <Link href="/events" className={page.back}>Eventi BMX</Link>
      </nav>
    </main>
  );
}
