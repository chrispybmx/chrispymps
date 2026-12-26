'use client';

import MapIcon from '@/components/MapIcon';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useUser } from '@/hooks/useUser';
import { tipoSpot } from '@/lib/constants';
import type { SpotType } from '@/lib/types';
import { miniatura } from '@/lib/immagini';

interface FavSpot {
  id: string; slug: string; name: string;
  type: SpotType; city?: string;
  spot_photos?: { url: string; position: number }[];
}

interface Props {
  profileId: string;
}

/** I salvati li vede solo il proprietario del profilo: si leggono con la sua sessione. */
export default function FavoritesSection({ profileId }: Props) {
  const [spots, setSpots] = useState<FavSpot[]>([]);
  const user = useUser();
  const token = user?.id === profileId ? user.accessToken : null;

  useEffect(() => {
    if (!token) { setSpots([]); return; }
    let cancelled = false;
    fetch('/api/favorites', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(j => { if (!cancelled && j.ok) setSpots(j.data ?? []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [token]);

  if (spots.length === 0) return null;

  return (
    <div style={{ marginTop: 28 }}>
      <h2 style={{
        font: 'var(--type-section)',
        margin: '0 0 14px',
        borderTop: '1px solid var(--gray-700)', paddingTop: 24,
      }}>
        I tuoi spot salvati ({spots.length})
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {spots.map(spot => {
          const tipo = tipoSpot(spot.type);
          const cover = spot.spot_photos?.sort((a, b) => a.position - b.position)?.[0]?.url;
          return (
            <Link key={spot.id} href={`/map/spot/${spot.slug}`} style={{ textDecoration: 'none', display: 'block', minWidth: 0 }}>
              <div style={{ background: 'var(--gray-800)', border: '1px solid var(--gray-700)', borderRadius: 8, overflow: 'hidden' }}>
                <div style={{ width: '100%', paddingBottom: '100%', background: 'var(--gray-700)', overflow: 'hidden', position: 'relative' }}>
                  {cover
                    ? <img src={miniatura(cover, 480)} alt={spot.name} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                    : <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><MapIcon name={spot.type} size={28} /></div>}
                </div>
                <div style={{ padding: '8px 10px', height: 52, overflow: 'hidden' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--bone)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 3 }}>{spot.name}</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {tipo.label}{spot.city ? ` · ${spot.city}` : ''}
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
