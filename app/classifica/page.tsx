import type { Metadata } from 'next';
import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase';
import { tipoSpot } from '@/lib/constants';
import { publicSpotPhotos } from '@/lib/public-spot-photos';
import type { SpotType, SpotCondition } from '@/lib/types';
import BottomNav from '@/components/BottomNav';
import MapIcon from '@/components/MapIcon';
import SecondaryPage from '@/components/SecondaryPage';
import styles from '@/components/SecondaryPage.module.css';
import { LEVELS } from '@/lib/levels';
import { miniatura } from '@/lib/immagini';

export const metadata: Metadata = {
  title: 'Classifica Spot BMX e Rider',
  description: 'I migliori spot BMX, skatepark e park scooter in Italia per qualità e documentazione. Top rider e spot più fotografati.',
  alternates: { canonical: 'https://maps.chrispybmx.com/classifica' },
  keywords: ['classifica spot BMX', 'migliori skatepark Italia', 'top rider BMX', 'spot più fotografati'],
  openGraph: {
    title: 'Classifica | RideLokals',
    description: 'Top spot e rider BMX in Italia.',
    url: 'https://maps.chrispybmx.com/classifica',
    siteName: 'RideLokals',
    locale: 'it_IT',
    type: 'website',
    images: [{ url: '/opengraph-image', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image', site: '@chrispy_bmx', title: 'Classifica | RideLokals' },
};

export const revalidate = 600;

interface SpotRow {
  id: string; slug: string; name: string;
  type: SpotType; city?: string; condition: SpotCondition;
  cover_url?: string; likes_count: number;
}

interface RiderRow {
  username: string; spot_count: number; xp: number; level: string; level_image: string; avatar_url?: string;
}

/* ── Livelli: sorgente unica in lib/levels.ts ── */
function getLevelForXP(xp: number) {
  for (const l of LEVELS) { if (xp >= l.threshold) return l; }
  return LEVELS[LEVELS.length - 1];
}

async function getData(): Promise<{ topSpots: SpotRow[]; topRiders: RiderRow[] }> {
  const supabase = await supabaseServer();

  /* TOP SPOT — sorted by likes (most voted) */
  const { data: spotsRaw, error: spotsError } = await supabase
    .from('spots')
    .select('id, slug, name, type, city, condition, likes_count, spot_photos(url, position, moderation_status)')
    .eq('status', 'approved')
    .order('likes_count', { ascending: false })
    .limit(20);

  if (spotsError) throw new Error('Could not load top spots');

  const topSpots: SpotRow[] = (spotsRaw ?? []).map(s => {
    return {
      id: s.id, slug: s.slug, name: s.name,
      type: s.type as SpotType,
      city: s.city ?? undefined,
      condition: s.condition as SpotCondition,
      cover_url: publicSpotPhotos(s.spot_photos as { url: string; position: number; moderation_status: string | null }[])[0]?.url,
      likes_count: s.likes_count ?? 0,
    };
  });

  /* TOP RIDER — with XP from user_stats */
  const { data: ridersRaw, error: ridersError } = await supabase
    .from('spots')
    .select('submitted_by_username')
    .eq('status', 'approved')
    .not('submitted_by_username', 'is', null);

  if (ridersError) throw new Error('Could not load riders');

  const riderMap = new Map<string, number>();
  (ridersRaw ?? []).forEach(s => {
    const un = s.submitted_by_username as string;
    riderMap.set(un, (riderMap.get(un) ?? 0) + 1);
  });

  // Get XP for all riders
  const usernames = Array.from(riderMap.keys());
  const { data: profiles } = await supabase
    .from('profiles')
    .select('username, id, avatar_url')
    .in('username', usernames);

  const userIds = (profiles ?? []).map(p => p.id);
  const { data: statsRaw } = userIds.length > 0
    ? await supabase.from('user_stats').select('user_id, lifetime_xp').in('user_id', userIds)
    : { data: [] };

  const xpMap = new Map<string, number>();
  const avatarMap = new Map<string, string>();
  (profiles ?? []).forEach(p => {
    const stat = (statsRaw ?? []).find(s => s.user_id === p.id);
    xpMap.set(p.username, stat?.lifetime_xp ?? 0);
    if (p.avatar_url) avatarMap.set(p.username, p.avatar_url);
  });

  const topRiders: RiderRow[] = Array.from(riderMap.entries())
    .map(([username, count]) => {
      const xp = xpMap.get(username) ?? 0;
      const level = getLevelForXP(xp);
      return { username, spot_count: count, xp, level: level.name, level_image: level.image, avatar_url: avatarMap.get(username) };
    })
    .sort((a, b) => b.xp - a.xp || b.spot_count - a.spot_count)
    .slice(0, 15);

  return { topSpots, topRiders };
}

const Position = ({ index }: { index: number }) => (
  <span className={`${styles.position} ${index < 3 ? styles.leading : ''}`}>{index + 1}</span>
);

export default async function ClassificaPage() {
  const { topSpots, topRiders } = await getData();

  return (
    <>
      <SecondaryPage title="Classifica" intro="I rider che aggiungono di più alla mappa e gli spot più votati." withNav>
        <section className={styles.section}>
          <h2 className={styles.sectionHeading}>Rider<span>per XP</span></h2>
          <ol className={styles.list}>
            {topRiders.map((rider, i) => (
              <li key={rider.username}>
                <Link href={`/u/${rider.username}`} className={styles.row}>
                  <Position index={i} />
                  <span className={`${styles.thumb} ${styles.round}`}>
                    {rider.avatar_url ? <img src={miniatura(rider.avatar_url, 120)} alt="" loading="lazy" /> : rider.username[0].toUpperCase()}
                  </span>
                  <span className={styles.rowBody}>
                    <span className={styles.rowTitle}>@{rider.username}</span>
                    <span className={styles.rowMeta}>{rider.level} · {rider.spot_count} spot</span>
                  </span>
                  <img src={rider.level_image} alt="" width={28} height={28} style={{ objectFit: 'contain' }} />
                  <span className={styles.score}>{rider.xp} <small>XP</small></span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionHeading}>Spot<span>per voti</span></h2>
          <ol className={styles.list}>
            {topSpots.map((spot, i) => (
              <li key={spot.id}>
                <Link href={`/map/spot/${spot.slug}`} className={styles.row}>
                  <Position index={i} />
                  <span className={styles.thumb}>
                    {spot.cover_url ? <img src={miniatura(spot.cover_url, 300)} alt="" loading="lazy" /> : <MapIcon name={spot.type} size={24} />}
                  </span>
                  <span className={styles.rowBody}>
                    <span className={styles.rowTitle}>{spot.name}</span>
                    <span className={styles.rowMeta}>{[tipoSpot(spot.type).label, spot.city].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className={styles.score}>{spot.likes_count} <small>{spot.likes_count === 1 ? 'voto' : 'voti'}</small></span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </SecondaryPage>
      <BottomNav />
    </>
  );
}
