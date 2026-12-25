'use client';

import 'leaflet/dist/leaflet.css';
import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import type { Spot } from '@/lib/types';
import { PALETTE, tipoSpot } from '@/lib/constants';
import { miniatura } from '@/lib/immagini';
import { conditionText } from '@/lib/spot-trust';
import { useFavorites } from '@/hooks/useFavorites';
import MapIcon from '@/components/MapIcon';
import page from '@/components/SecondaryPage.module.css';
import { OSM_CREDIT, OSM_TILES } from '@/lib/map-tiles';

/* ── Mini mappa Leaflet ── */
function CityMiniMap({
  spots, activeId, fillHeight = false,
}: {
  spots: Spot[];
  activeId: string | null;
  fillHeight?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef       = useRef<import('leaflet').Map | null>(null);
  const markersRef   = useRef<Map<string, import('leaflet').CircleMarker>>(new Map());
  const flyTimeout   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstActive  = useRef(activeId);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;
    const markers = markersRef.current;

    import('leaflet').then((L) => {
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        zoomControl: false,
        dragging: true, scrollWheelZoom: true,
        doubleClickZoom: true, touchZoom: true, keyboard: false,
      });

      L.tileLayer(OSM_TILES, {
        attribution: OSM_CREDIT,
        maxZoom: 18, className: 'osm-tiles',
      }).addTo(map);

      mapRef.current = map;

      spots.forEach((spot) => {
        const m = L.circleMarker([spot.lat, spot.lon], {
          radius: 7, fillColor: PALETTE.orange,
          color: PALETTE.black, weight: 1.5, fillOpacity: 0.75,
        }).addTo(map);
        markersRef.current.set(spot.id, m);
      });

      if (spots.length === 1) {
        map.setView([spots[0].lat, spots[0].lon], 14);
      } else if (spots.length > 1) {
        const bounds = L.latLngBounds(spots.map(s => [s.lat, s.lon] as [number, number]));
        map.fitBounds(bounds, { padding: [28, 28], maxZoom: 15 });
      }
    });

    return () => {
      cancelled = true;
      if (flyTimeout.current) clearTimeout(flyTimeout.current);
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
      markers.clear();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => {
      m.setStyle({ fillColor: PALETTE.orange, fillOpacity: 0.75, radius: 7 });
    });

    if (activeId) {
      const active = markersRef.current.get(activeId);
      if (active) {
        active.setStyle({ fillColor: '#ffffff', fillOpacity: 1, radius: 12 });
        active.bringToFront();
      }
      const spot = spots.find(s => s.id === activeId);
      // All'apertura resta l'inquadratura di tutta la città.
      if (spot && activeId !== firstActive.current) {
        firstActive.current = null;
        if (flyTimeout.current) clearTimeout(flyTimeout.current);
        flyTimeout.current = setTimeout(() => {
          map.flyTo([spot.lat, spot.lon], 14, { duration: 0.55, easeLinearity: 0.5 });
        }, 60);
      }
    }
    return () => { if (flyTimeout.current) clearTimeout(flyTimeout.current); };
  }, [activeId, spots]);

  const activeName = activeId ? spots.find(s => s.id === activeId)?.name ?? null : null;

  return (
    <div style={{
      position: 'relative',
      width: '100%', height: '100%',
      background: 'var(--gray-800)',
      borderBottom: fillHeight ? 'none' : '1px solid var(--gray-700)',
      borderLeft: fillHeight ? '1px solid var(--gray-700)' : 'none',
    }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {activeName && (
        <div style={{
          position: 'absolute', bottom: 10, left: 10, pointerEvents: 'none',
          background: 'rgba(10,10,10,0.86)', borderRadius: 4, padding: '4px 10px',
          fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--orange)',
          
          maxWidth: '80%',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {activeName}
        </div>
      )}
    </div>
  );
}

interface Props {
  spots: Spot[];
}

export default function CityMapList({ spots }: Props) {
  const { isFav, toggleFav } = useFavorites();
  const [activeId, setActiveId] = useState<string | null>(spots[0]?.id ?? null);
  const [isWide,   setIsWide]   = useState(false);

  const cardRefs = useRef<Map<string, Element>>(new Map());
  const ioRef    = useRef<IntersectionObserver | null>(null);

  /* Detect viewport width (desktop vs mobile) */
  useEffect(() => {
    const check = () => setIsWide(window.innerWidth >= 720);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  /* IntersectionObserver: attiva il pin sulla mappa mentre scrolli */
  useEffect(() => {
    ioRef.current = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = (entry.target as HTMLElement).dataset.spotId;
            if (id) setActiveId(id);
            break;
          }
        }
      },
      { rootMargin: isWide ? '-20% 0px -50% 0px' : '-30% 0px -45% 0px', threshold: 0 }
    );
    cardRefs.current.forEach(el => ioRef.current!.observe(el));
    return () => ioRef.current?.disconnect();
  }, [spots, isWide]);

  const setCardRef = useCallback((id: string, el: Element | null) => {
    if (el) { cardRefs.current.set(id, el); ioRef.current?.observe(el); }
    else    { cardRefs.current.delete(id); }
  }, []);

  if (spots.length === 0) return null;

  /* ─── DESKTOP: lista sinistra + mappa sticky destra ─── */
  if (isWide) {
    return (
      <div style={{ display: 'flex', alignItems: 'flex-start', minHeight: '100dvh' }}>

        {/* Lista spot (scroll della pagina) */}
        <div style={{ flex: 1, minWidth: 0, padding: '20px 24px 60px' }}>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {spots.map(spot => (
              <SpotRow
                key={spot.id}
                spot={spot}
                isActive={activeId === spot.id}
                saved={isFav(spot.id)}
                onSave={() => toggleFav(spot.id)}
                setRef={(el) => setCardRef(spot.id, el)}
              />
            ))}
          </div>
        </div>

        {/* Mappa sticky destra */}
        <div style={{
          width: 380, flexShrink: 0,
          position: 'sticky', top: 0,
          height: '100dvh', overflow: 'hidden',
        }}>
          <CityMiniMap spots={spots} activeId={activeId} fillHeight />
        </div>
      </div>
    );
  }

  /* ─── MOBILE: mappa in cima sticky + lista sotto ─── */
  return (
    <div>
      {/* Mappa sticky in alto */}
      <div style={{ position: 'sticky', top: 0, zIndex: 20, height: 200, overflow: 'hidden' }}>
        <CityMiniMap spots={spots} activeId={activeId} fillHeight={false} />
      </div>

      {/* Lista spot */}
      <div style={{ padding: '14px 16px 48px' }}>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {spots.map(spot => (
            <SpotRow
              key={spot.id}
              spot={spot}
              isActive={activeId === spot.id}
              saved={isFav(spot.id)}
              onSave={() => toggleFav(spot.id)}
              setRef={(el) => setCardRef(spot.id, el)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function SpotRow({ spot, isActive, saved, onSave, setRef }: {
  spot: Spot; isActive: boolean; saved: boolean; onSave: () => void; setRef: (el: Element | null) => void;
}) {
  const cover = (spot.spot_photos ?? []).slice().sort((a, b) => a.position - b.position)[0]?.url;
  const meta = [tipoSpot(spot.type).label, spot.condition !== 'alive' ? conditionText(spot.condition) : null, spot.submitted_by_username ? `@${spot.submitted_by_username}` : null];

  return (
    <li ref={setRef} data-spot-id={spot.id} style={{ display: 'flex', alignItems: 'center', background: isActive ? 'var(--gray-800)' : undefined }}>
      <Link href={`/map/spot/${spot.slug}`} className={page.row} style={{ flex: 1, minWidth: 0, paddingLeft: 8 }}>
        <span className={page.thumb}>
          {cover ? <img src={miniatura(cover, 200)} alt="" loading="lazy" /> : <MapIcon name={spot.type} size={24} />}
        </span>
        <span className={page.rowBody}>
          <span className={page.rowTitle}>{spot.name}</span>
          <span className={page.rowMeta}>{meta.filter(Boolean).join(' · ')}</span>
        </span>
      </Link>
      <button type="button" onClick={onSave} aria-pressed={saved} aria-label={saved ? `Togli ${spot.name} dai preferiti` : `Salva ${spot.name} nei preferiti`}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, flexShrink: 0, border: 0, background: 'none', color: saved ? 'var(--orange)' : 'var(--gray-400)', cursor: 'pointer' }}>
        <MapIcon name="heart" size={20} filled={saved} />
      </button>
    </li>
  );
}
