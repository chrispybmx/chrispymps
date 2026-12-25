'use client';

import { useState, useEffect, useRef } from 'react';
import { requestSignIn } from '@/lib/auth-navigation';
import { useUser } from '@/hooks/useUser';
import { useFavorites } from '@/hooks/useFavorites';
import { useToast } from './Toast';
import MapIcon from './MapIcon';
import { useLanguage } from './LanguageProvider';

interface Props {
  spotId: string;
  initialLikes: number;
}

export default function SpotPageActions({ spotId, initialLikes }: Props) {
  const user = useUser();
  const { isFav, toggleFav, loaded, pendingIds, error: favoriteError } = useFavorites();
  const {text} = useLanguage();
  const identity = useRef(user?.id); identity.current = user?.id;
  const { toast } = useToast();

  // Likes
  const likeVersion = useRef(0);
  const [likeCount, setLikeCount] = useState(initialLikes);
  const [liked, setLiked] = useState(false);
  const [likeLoading, setLikeLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLiked(false);
    const version = ++likeVersion.current;
    const headers: Record<string,string> = {};
    if (user) headers.Authorization = `Bearer ${user.accessToken}`;
    fetch(`/api/spot-likes?spot_id=${spotId}`, {headers, signal:controller.signal})
      .then(response => response.json()).then(result => { if (result.ok && !controller.signal.aborted && version === likeVersion.current) {setLikeCount(result.count);setLiked(result.hasLiked);} }).catch(() => {});
    return () => controller.abort();
  }, [spotId, user]);

  const handleLike = async () => {
    if (!user || likeLoading) { if (!user) requestSignIn(); return; }
    setLikeLoading(true);
    ++likeVersion.current;
    const actor = user.id;
    try {
      const res = await fetch('/api/spot-likes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.accessToken}` },
        body: JSON.stringify({ spot_id: spotId }),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) throw new Error();
      if (identity.current === actor) { setLiked(j.hasLiked); setLikeCount(j.count); }
    } catch { toast(text('Voto non salvato. Riprova.', 'Vote not saved. Try again.'), 'error'); }
    finally { setLikeLoading(false); }
  };

  const handleFav = () => { if (loaded) toggleFav(spotId); };
  const faved = isFav(spotId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {favoriteError && <p role="alert" style={{fontSize:14}}>{text('Preferiti non sincronizzati. Riprova dalla pagina Preferiti.', 'Favorites are not synced. Try again from Favorites.')}</p>}
      {/* Top row: + */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button aria-label={text("Mi piace","Like")} disabled={likeLoading} aria-pressed={liked} onClick={handleLike}
          style={{
            display: 'flex', alignItems: 'center', gap: 3,
            minHeight: 44, minWidth: 44, padding: '4px 8px', borderRadius: 6, border: 'none',
            background: liked ? 'rgba(255,106,0,0.15)' : 'transparent',
            color: liked ? 'var(--orange)' : 'var(--gray-500)',
            fontFamily: 'var(--font-mono)', fontSize: 13,
            cursor: 'pointer', fontWeight: liked ? 700 : 400,
            transition: 'background-color .15s, border-color .15s, color .15s',
          }}>
          <MapIcon name="like" size={18} />{likeCount > 0 ? ` ${likeCount}` : ''}
        </button>
        <button disabled={!loaded || pendingIds.has(spotId)} aria-label={faved ? text("Rimuovi dai preferiti","Remove from favorites") : text("Aggiungi ai preferiti","Save to favorites")} aria-pressed={faved} onClick={handleFav}
          style={{
            minHeight: 44, minWidth: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px 6px', borderRadius: 6,
            border: 'none', background: 'transparent',
            fontSize: 18, cursor: 'pointer',
            transition: 'transform 0.2s',
            transform: faved ? 'scale(1.15)' : 'scale(1)',
          }}>
          <MapIcon name="heart" filled={faved} />
        </button>
      </div>
    </div>
  );
}

/** Standalone star rating component for spot detail page body */
export function SpotStarRating({ spotId }: { spotId: string }) {
  const {text} = useLanguage();
  const user = useUser();
  const { toast } = useToast();
  const [myRating, setMyRating] = useState(0);
  const [avgRating, setAvgRating] = useState(0);
  const [count, setCount] = useState(0);
  const [hover, setHover] = useState(0);

  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const version = useRef(0);
  const identity = useRef(user?.id); identity.current = user?.id;
  useEffect(() => {
    const controller = new AbortController();
    const generation = ++version.current;
    setMyRating(0);
    const headers: Record<string, string> = {};
    if (user) headers.Authorization = `Bearer ${user.accessToken}`;
    fetch(`/api/spot-ratings?spot_id=${spotId}`, { headers, signal: controller.signal })
      .then(r => r.json())
      .then(j => { if (j.ok && !controller.signal.aborted && version.current === generation) { setMyRating(j.myRating); setAvgRating(j.avg); setCount(j.count); } })
      .catch(() => {});
    return () => controller.abort();
  }, [spotId, user]);

  const handleStar = async (star: number) => {
    if (!user) { requestSignIn(); return; }
    if (busy.current) return;
    busy.current = true; setSaving(true); ++version.current;
    const actor = user.id;
    try {
      const res = await fetch('/api/spot-ratings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.accessToken}` },
        body: JSON.stringify({ spot_id: spotId, rating: star === myRating ? 0 : star }),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) throw new Error();
      if (identity.current === actor) { setMyRating(j.myRating); setAvgRating(j.avg); setCount(j.count); }
    } catch { if (identity.current === actor) toast(text('Voto non salvato. Riprova.', 'Vote not saved. Try again.'), 'error'); }
    finally { busy.current = false; setSaving(false); setHover(0); }
  };

  const display = hover || myRating;

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '10px 14px', marginBottom: 16,
      background: 'var(--gray-800)', borderRadius: 8,
      border: '1px solid var(--gray-700)',
    }}>
      <div style={{ display: 'flex', gap: 2 }}>
        {[1, 2, 3, 4, 5].map(star => (
          <button key={star} disabled={saving || user === undefined} aria-busy={saving} aria-label={text(`Vota ${star} ${star === 1 ? 'stella' : 'stelle'}`, `Rate ${star} ${star === 1 ? 'star' : 'stars'}`)} aria-pressed={myRating === star}
            onClick={() => handleStar(star)}
            onMouseEnter={() => setHover(star)}
            onMouseLeave={() => setHover(0)}
            style={{
              background: 'none', border: 'none', padding: '2px', minHeight: 44, minWidth: 44, display: 'grid', placeItems: 'center',
              cursor: 'pointer', fontSize: 22, lineHeight: 1,
              color: star <= display ? 'var(--orange)' : 'var(--gray-500)',
              transition: 'color 0.1s, transform 0.1s',
              transform: star === hover ? 'scale(1.2)' : 'scale(1)',
            }}>
            <MapIcon name="star" size={26} filled={star <= display} />
          </button>
        ))}
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--gray-400)' }}>
        {count > 0 ? `${avgRating.toFixed(1)} · ${count} ${count === 1 ? text('voto','vote') : text('voti','votes')}` : text('Vota questo spot','Rate this spot')}
      </div>
    </div>
  );
}
