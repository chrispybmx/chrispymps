import MapIcon from '@/components/MapIcon';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CITTA_ITALIANE, APP_CONFIG } from '@/lib/constants';
import { SPOT_PAGES } from '@/lib/spot-pages';
import { safeJsonLd } from '@/lib/json-ld';
import { getApprovedCityNames } from '@/lib/spot-cities';
import { citySlug, CITY_SLUG_RE } from '@/lib/slugify';

const url = `${APP_CONFIG.url}/skate-maps`;

export const metadata: Metadata = {
  title: { absolute: 'Mappa skatepark e spot BMX in Italia, città per città' },
  description: 'Skatepark, bowl, pumptrack e street spot città per città, con foto e posizione. Mappa gratuita, aggiornata dai rider. Trova dove girare vicino a te.',
  alternates: { canonical: url },
  keywords: [
    'skate maps Italia', 'skatepark Italia', 'mappa skatepark', 'bowl skate Italia',
    'pumptrack Italia', 'street spot skate', 'park scooter Italia', 'skatepark vicino a me',
  ],
  openGraph: {
    title: 'Skate Maps Italia | Lokals Maps',
    description: 'Trova skatepark, bowl, street spot e pumptrack in tutta Italia.',
    url,
    siteName: 'Lokals Maps',
    locale: 'it_IT',
    type: 'website',
    images: [{ url: '/opengraph-image', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image', site: '@chrispy_bmx', title: 'Skate Maps Italia | Lokals Maps' },
};

const FAQ = [
  {
    q: 'Come trovo uno skatepark vicino a me?',
    a: 'Apri la mappa su Lokals Maps, attiva la geolocalizzazione e filtra per tipo "Park". Vedrai tutti gli skatepark verificati nella tua zona.',
  },
  {
    q: 'Posso aggiungere uno spot alla mappa?',
    a: 'Certo! Registrati gratuitamente, clicca su "+ Spot" e compila il form con posizione, foto e descrizione. Ogni spot viene verificato manualmente prima di apparire.',
  },
  {
    q: 'La mappa include anche bowl e pumptrack?',
    a: 'S\u00ec, Lokals Maps include bowl, pumptrack, street spot, rail, ledge, gap, plaza, trail e DIY oltre ai classici skatepark.',
  },
  {
    q: 'Lokals Maps \u00e8 gratuito?',
    a: 'Completamente gratuito, senza pubblicit\u00e0. \u00c8 un progetto indipendente della community BMX italiana.',
  },
];

const faqJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map(f => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a },
  })),
};

const SPOT_TYPES = SPOT_PAGES.map(item => ({ key: item.types[0], ...item }));

/** Solo citta' con spot pubblicati: le altre pagine sono vuote e in noindex. */
async function getCities() {
  const cities = new Map<string, string>();
  try {
    for (const name of await getApprovedCityNames()) {
      const slug = citySlug(name);
      if (CITY_SLUG_RE.test(slug) && !['spot', 'about', 'support'].includes(slug) && !cities.has(slug)) {
        cities.set(slug, CITTA_ITALIANE.find(city => city.value === slug)?.label ?? name);
      }
    }
  } catch { return []; }
  return [...cities].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'it'));
}

const EXPLORE = [
  ['/scopri', 'Tutti gli spot'], ['/events', 'Eventi BMX'], ['/classifica', 'Classifica'],
  ['/cerca-spot', 'Chiedi uno spot'], ['/news', 'News'], ['/newsletter', 'Newsletter'],
] as const;

export default async function SkateMapPage() {
  const cities = await getCities();
  return (
    <div style={{ background: 'var(--black)', minHeight: '100dvh' }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }} />

      {/* Header */}
      <div style={{ borderBottom: '1px solid var(--gray-700)', background: 'rgba(10,10,10,0.98)' }}>
        <div style={{ maxWidth: 780, margin: '0 auto', padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link href="/" style={{ color: 'var(--gray-400)', textDecoration: 'none', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
            ← Mappa
          </Link>
        </div>
      </div>

      <div style={{ maxWidth: 780, margin: '0 auto', padding: '32px 20px 60px' }}>

        {/* Hero */}
        <h1 style={{ font: 'var(--type-page)', letterSpacing: '-.01em', color: 'var(--bone)', margin: '0 0 12px' }}>
          Mappa di skatepark e spot in Italia
        </h1>
        <p style={{ color: 'var(--gray-400)', fontSize: 16, lineHeight: 1.7, margin: '0 0 32px', maxWidth: 560 }}>
          La mappa community italiana di skatepark, bowl, street spot, pumptrack e park scooter.
          Aggiornata dalla community, verificata a mano. Gratuita, senza pubblicità.
        </p>

        <Link href="/" style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          fontFamily: 'var(--font-mono)', fontSize: 15, fontWeight: 600,
          background: 'var(--orange)', color: '#000',
          padding: '12px 24px', borderRadius: 8, textDecoration: 'none',
          marginBottom: 40,
        }}>
          Apri la mappa
        </Link>

        {/* Spot types */}
        <section style={{ marginBottom: 40 }}>
          <h2 style={{ font: 'var(--type-section)', color: 'var(--bone)', margin: '0 0 16px' }}>
            Tipi di spot
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
            {SPOT_TYPES.map(t => (
              <Link key={t.key} href={`/spot/${t.slug}`} style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '12px 14px',
                background: 'var(--gray-800)', border: '1px solid var(--gray-700)', borderRadius: 8,
                textDecoration: 'none', fontFamily: 'var(--font-mono)', fontSize: 14,
                color: 'var(--bone)',
              }}>
                <MapIcon name={t.key} size={18} />
                <span>{t.label}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Cities grid */}
        {cities.length > 0 && <section style={{ marginBottom: 40 }}>
          <h2 style={{ font: 'var(--type-section)', color: 'var(--bone)', margin: '0 0 16px' }}>
            Spot per città
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
            {cities.map(c => (
              <Link key={c.value} href={`/map/${c.value}`} style={{
                padding: '10px 12px',
                background: 'var(--gray-800)', border: '1px solid var(--gray-700)', borderRadius: 6,
                textDecoration: 'none', fontFamily: 'var(--font-mono)', fontSize: 13,
                color: 'var(--bone)', textAlign: 'center',
              }}>
                {c.label}
              </Link>
            ))}
          </div>
        </section>}

        <nav aria-label="Esplora" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 20px', marginBottom: 40 }}>
          {EXPLORE.map(([href, label]) => (
            <Link key={href} href={href} style={{ color: 'var(--orange)', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>{label}</Link>
          ))}
        </nav>

        {/* FAQ */}
        <section style={{ marginBottom: 40 }}>
          <h2 style={{ font: 'var(--type-section)', color: 'var(--bone)', margin: '0 0 16px' }}>
            Domande frequenti
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {FAQ.map((f, i) => (
              <div key={i} style={{ background: 'var(--gray-800)', border: '1px solid var(--gray-700)', borderRadius: 8, padding: '16px 18px' }}>
                <h3 style={{ font: 'var(--type-item)', color: 'var(--bone)', margin: '0 0 8px' }}>
                  {f.q}
                </h3>
                <p style={{ color: 'var(--gray-400)', fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                  {f.a}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Footer CTA */}
        <div style={{ textAlign: 'center', paddingTop: 20, borderTop: '1px solid var(--gray-700)' }}>
          <Link href="/" style={{
            fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--orange)',
            textDecoration: 'none', border: '1px solid var(--orange)',
            padding: '10px 24px', borderRadius: 6, display: 'inline-block',
          }}>
            Esplora la mappa
          </Link>
        </div>
      </div>
    </div>
  );
}
