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
    // Risposta immediata al tocco; se il salvataggio fallisce si torna indietro.
    const before = { liked, likeCount };
    setLiked(!liked); setLikeCount(Math.max(0, likeCount + (liked ? -1 : 1)));
    try {
      const res = await fetch('/api/spot-likes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.accessToken}` },
        body: JSON.stringify({ spot_id: spotId }),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) throw new Error();
      if (identity.current === actor) { setLiked(j.hasLiked); setLikeCount(j.count); }
    } catch { if (identity.current === actor) { setLiked(before.liked); setLikeCount(before.likeCount); } toast(text('Voto non salvato. Riprova.', 'Vote not saved. Try again.'), 'error'); }
    finally { setLikeLoading(false); }
  };

  const handleFav = () => { if (loaded) toggleFav(spotId); };
  const faved = isFav(spotId);

  return (
    <>
      <div className="cm-detail-secondary cm-detail-react">
        <button type="button" className="cm-detail-btn" disabled={likeLoading} aria-pressed={liked} onClick={handleLike}>
          <MapIcon name="like" size={20} />{text('Mi piace', 'Like')}{likeCount > 0 && <span className="cm-detail-count">{likeCount}</span>}
        </button>
        <button type="button" className="cm-detail-btn" disabled={!loaded || pendingIds.has(spotId)} aria-pressed={faved} onClick={handleFav}>
          <MapIcon name="heart" size={20} filled={faved} />{faved ? text('Salvato', 'Saved') : text('Salva', 'Save')}
        </button>
      </div>
      {favoriteError && <p role="alert" style={{ fontSize: 14, margin: '0 0 8px' }}>{text('Preferiti non sincronizzati. Riprova dalla pagina Preferiti.', 'Favorites are not synced. Try again from Favorites.')}</p>}
    </>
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
