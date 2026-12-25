import type { Metadata } from 'next';
import { cache } from 'react';
import styles from '@/components/SecondaryPage.module.css';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { APP_CONFIG } from '@/lib/constants';
import NewsComments from '@/components/NewsComments';
import NewsletterSignup from '@/components/NewsletterSignup';
import { supabaseServer } from '@/lib/supabase';
import { safeJsonLd } from '@/lib/json-ld';

interface NewsPhoto {
  id: string;
  url: string;
  position: number;
  caption?: string | null;
}

interface NewsArticle {
  id: string;
  slug: string;
  title: string;
  excerpt?: string;
  body?: string;
  cover_url?: string;
  tags?: string;
  published_at?: string;
  created_at: string;
  news_photos?: NewsPhoto[];
  post_type?: string;
  request_city?: string;
  request_resolved?: boolean;
}

/** cache(): la query gira una volta sola per richiesta, condivisa tra
    generateMetadata (dove sta il check di esistenza) e il componente. */
const getArticle = cache(async (slug: string): Promise<NewsArticle | null> => {
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('news')
    .select('id, slug, title, excerpt, body, cover_url, tags, published_at, created_at, post_type, request_city, request_resolved, news_photos(id, url, position, caption)')
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();

  if (error) {
    // Un errore del database non e' «articolo inesistente»: 404 lo toglierebbe da Google.
    console.error('[news/slug] Supabase error:', error.message);
    throw new Error('Could not load article');
  }

  if (data?.news_photos) {
    data.news_photos.sort((a: { position: number }, b: { position: number }) => a.position - b.position);
  }
  return data as NewsArticle | null;
});

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const params = await props.params;
  // notFound() QUI (oltre che nel componente) contro il soft-404: serve la 404
  // page con noindex/nofollow invece di metadata su articoli inesistenti.
  // NOTA VERIFICATA: lo status resta 200 finché esiste app/news/loading.tsx —
  // il suo Suspense boundary fa flushare lo shell prima che notFound() possa
  // impostare il 404. Prova: rimuovendo quel file /news/non-esiste torna 404.
  const article = await getArticle(params.slug);
  if (!article) notFound();

  const url         = `${APP_CONFIG.url}/news/${article.slug}`;
  const title       = article.title;
  const description = article.excerpt ?? `Leggi "${article.title}" su Chrispy Maps: news BMX, skate e scooter dall'Italia.`;
  const tags        = article.tags ? article.tags.split(',').map(t => t.trim()).filter(Boolean) : [];
  const coverImg    = article.cover_url ?? '/opengraph-image';
  const publishedAt = article.published_at ?? article.created_at;

  return {
    title,
    description,
    alternates: { canonical: url },
    keywords: [
      ...tags,
      'news BMX', 'notizie skate', 'BMX Italia', 'Chrispy BMX',
      'scooter freestyle', 'street BMX', 'skatepark Italia',
    ],
    authors: [{ name: 'Chrispy BMX', url: APP_CONFIG.url }],
    openGraph: {
      type:          'article',
      url,
      title,
      description,
      siteName:      'Chrispy Maps',
      locale:        'it_IT',
      publishedTime: publishedAt,
      modifiedTime:  article.created_at,
      authors:       ['Chrispy BMX'],
      tags,
      images: [{
        url:    coverImg,
        width:  1200,
        height: 630,
        alt:    article.title,
      }],
    },
    twitter: {
      card:        'summary_large_image',
      site:        '@chrispy_bmx',
      creator:     '@chrispy_bmx',
      title,
      description,
      images: [coverImg],
    },
  };
}

export default async function ArticlePage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const article = await getArticle(params.slug);
  if (!article) notFound();

  const date = article.published_at
    ? new Date(article.published_at).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' })
    : '';
  const tags = article.tags ? article.tags.split(',').map(t => t.trim()).filter(Boolean) : [];

  const articleJsonLd = {
    '@context':        'https://schema.org',
    '@type':           'NewsArticle',
    headline:          article.title,
    description:       article.excerpt ?? '',
    url:               `${APP_CONFIG.url}/news/${article.slug}`,
    datePublished:     article.published_at ?? article.created_at,
    dateModified:      article.created_at,
    inLanguage:        'it-IT',
    image:             article.cover_url ? [article.cover_url] : [`${APP_CONFIG.url}/opengraph-image`],
    author: [{
      '@type': 'Person',
      name:    'Christian Ceresato',
      url:     'https://www.instagram.com/chriceresato',
      alternateName: 'Chrispy BMX',
    }],
    publisher: {
      '@type': 'Organization',
      name:    'Chrispy Maps',
      url:     APP_CONFIG.url,
      logo: {
        '@type': 'ImageObject',
        url:     `${APP_CONFIG.url}/opengraph-image`,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id':   `${APP_CONFIG.url}/news/${article.slug}`,
    },
    keywords: tags.join(', '),
    about: {
      '@type': 'Thing',
      name:    'BMX, Skateboarding, Scooter Freestyle',
    },
  };

  // YouTube URL → embed video ID extraction
  const YT_RE = /^https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})(?:[&?].*)?$/;

  const getYouTubeId = (url: string): string | null => {
    const m = url.match(YT_RE);
    return m ? m[1] : null;
  };

  // Parse body — support simple markdown-like: **bold**, *italic*, # headings, - lists, blank lines = paragraphs, YouTube embeds
  const renderBody = (text: string) => {
    return text
      .split('\n\n')
      .map((block, i) => {
        const trimmed = block.trim();
        if (!trimmed) return null;

        // Markdown image: ![alt](url)
        const imgMatch = trimmed.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/);
        if (imgMatch) return (
          <img key={i} src={imgMatch[2]} alt={imgMatch[1]}
               style={{ width: '100%', maxWidth: '100%', height: 'auto', display: 'block', margin: '16px auto', borderRadius: 8 }}
               loading="lazy" />
        );

        // Markdown linked image: [![alt](img)](link)
        const imgLinkMatch = trimmed.match(/^\[!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)\]\((https?:\/\/[^\s)]+)\)$/);
        if (imgLinkMatch) return (
          <a key={i} href={imgLinkMatch[3]} target="_blank" rel="noopener noreferrer" style={{ display: 'block' }}>
            <img src={imgLinkMatch[2]} alt={imgLinkMatch[1]}
                 style={{ width: '100%', maxWidth: '100%', height: 'auto', display: 'block', margin: '16px auto', borderRadius: 8 }}
                 loading="lazy" />
          </a>
        );

        // YouTube embed — standalone URL on its own block
        const ytId = getYouTubeId(trimmed);
        if (ytId) return (
          <div key={i} style={{ position: 'relative', paddingBottom: '56.25%', height: 0, overflow: 'hidden', borderRadius: 8, margin: '0 0 18px' }}>
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0`}
              style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 'none' }}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              title="Video"
              loading="lazy"
            />
          </div>
        );

        // Heading
        if (trimmed.startsWith('# ')) return (
          <h2 key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: 22, color: 'var(--orange)', margin: '28px 0 10px', lineHeight: 1.3 }}>
            {trimmed.slice(2)}
          </h2>
        );
        if (trimmed.startsWith('## ')) return (
          <h3 key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: 18, color: 'var(--bone)', margin: '22px 0 8px', lineHeight: 1.3 }}>
            {trimmed.slice(3)}
          </h3>
        );

        // Bullet list
        if (trimmed.split('\n').every(l => l.startsWith('- '))) {
          const items = trimmed.split('\n').map(l => l.slice(2));
          return (
            <ul key={i} style={{ margin: '0 0 16px', paddingLeft: 20 }}>
              {items.map((item, j) => (
                <li key={j} style={{ color: 'var(--bone)', fontSize: 16, lineHeight: 1.7, marginBottom: 4 }}
                  dangerouslySetInnerHTML={{ __html: inlineFormat(item) }} />
              ))}
            </ul>
          );
        }

        // Regular paragraph
        return (
          <p key={i} style={{ color: 'var(--bone)', fontSize: 16, lineHeight: 1.8, margin: '0 0 18px' }}
            dangerouslySetInnerHTML={{ __html: inlineFormat(trimmed) }} />
        );
      });
  };

  const escapeHtml = (text: string) =>
    text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const link = (url: string, label: string) =>
    `<a href="${url}" target="_blank" rel="noopener noreferrer" style="color:var(--orange);text-decoration:underline">${label}</a>`;
  const inlineFormat = (text: string) =>
    escapeHtml(text)
      .replace(/\n/g, '<br/>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      // «&» in un indirizzo e' gia' diventato «&amp;»: va tenuto, non fermarsi li'.
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|https?:\/\/(?:&amp;|[^\s<&])+/g, (match, label, target) => {
        if (target) return link(target, label);
        // «(https://sito.it/).»: parentesi e punteggiatura finali non fanno parte dell'indirizzo.
        const url = match.replace(/[.,;:!?]*\)?[.,;:!?]*$/, end => (end.includes(')') && match.includes('(') ? ')' : ''));
        return link(url, url) + match.slice(url.length);
      });

  return (
    <div style={{ background: 'var(--black)', minHeight: '100dvh' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(articleJsonLd) }}
      />
      <header className={styles.header} style={{ maxWidth: 680, display: 'flex', justifyContent: 'space-between' }}>
        {article.post_type === 'request'
          ? <Link href="/cerca-spot" className={styles.back}>← Cerca spot</Link>
          : <Link href="/news" className={styles.back}>← Community</Link>}
        <Link href="/" className={styles.back}>Mappa</Link>
      </header>

      {/* Cover */}
      {article.cover_url && (
        <div className="news-cover-wrap" style={{ width: '100%', maxHeight: 420, overflow: 'hidden', position: 'relative' }}>
          <img
            className="news-cover-img"
            src={article.cover_url}
            alt={article.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
      )}

      {/* Content */}
      <div className="news-content-wrap" style={{ maxWidth: 680, margin: '0 auto', padding: '32px 20px 60px' }}>

        {/* Meta */}
        <div style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {date && (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)',  }}>
              {date}
            </span>
          )}
          {tags.map(t => (
            <span key={t} style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--orange)', border: '1px solid rgba(255,106,0,0.3)', borderRadius: 8, padding: '1px 7px' }}>
              #{t}
            </span>
          ))}
        </div>

        {/* Request badge */}
        {article.post_type === 'request' && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <span style={{
              fontFamily: 'var(--font-mono)', fontSize: 12,
              background: article.request_resolved ? 'rgba(0,200,81,0.15)' : 'rgba(255,106,0,0.15)',
              border: `1px solid ${article.request_resolved ? 'rgba(0,200,81,0.4)' : 'rgba(255,106,0,0.4)'}`,
              color: article.request_resolved ? '#00c851' : 'var(--orange)',
              padding: '3px 10px', borderRadius: 6, 
            }}>
              {article.request_resolved ? 'Risolto' : 'Richiesta aperta'}
            </span>
            {article.request_city && (
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)' }}>
                {article.request_city}
              </span>
            )}
          </div>
        )}

        {/* Title */}
        <h1 style={{
          fontFamily: 'var(--font-heading)',
          fontSize: 'clamp(32px, 6vw, 44px)',
          fontWeight: 700,
          color: 'var(--bone)',
          margin: '20px 0 12px',
          lineHeight: 1.1,
        }}>
          {article.title}
        </h1>

        {/* Excerpt (lead) */}
        {article.excerpt && (
          <p style={{
            fontSize: 18,
            color: 'var(--gray-400)',
            lineHeight: 1.6,
            margin: '0 0 28px',
          }}>
            {article.excerpt}
          </p>
        )}

        {/* Divider */}
        <div style={{ height: 1, background: 'var(--gray-700)', marginBottom: 28 }} />

        {/* Body */}
        <div>
          {article.body
            ? renderBody(article.body)
            : <p style={{ color: 'var(--gray-400)', fontFamily: 'var(--font-mono)', fontSize: 15 }}>Nessun contenuto disponibile.</p>
          }
        </div>

        {/* Extra photos */}
        {article.news_photos && article.news_photos.length > 0 && (
          <div style={{ margin: '28px 0 24px' }}>
            <div style={{
              display: 'grid',
              gridTemplateColumns: article.news_photos.length === 1 ? '1fr' : 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 12,
            }}>
              {article.news_photos.map(photo => (
                <div key={photo.id}>
                  <img
                    className="news-extra-photo"
                    src={photo.url}
                    alt={photo.caption ?? ''}
                    style={{ width: '100%', maxHeight: 520, objectFit: 'cover', borderRadius: 8, display: 'block' }}
                    loading="lazy"
                  />
                  {photo.caption && (
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)', marginTop: 6, textAlign: 'center' }}>
                      {photo.caption}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Newsletter Signup — MailerLite form */}
        <NewsletterSignup />

        {/* Comments */}
        <NewsComments newsId={article.id} newsSlug={article.slug} />

        {/* Footer nav */}
        <div style={{ marginTop: 32, paddingTop: 20, borderTop: '1px solid var(--gray-700)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Link href="/news" style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--orange)', textDecoration: 'none' }}>
            ← Tutte le news
          </Link>
          <Link href="/" style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--gray-400)', textDecoration: 'none', border: '1px solid var(--gray-700)', padding: '8px 16px', borderRadius: 4 }}>
            Vai alla mappa
          </Link>
        </div>
      </div>
    </div>
  );
}
