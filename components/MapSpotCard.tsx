'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import MapIcon from '@/components/MapIcon';
import { useLanguage } from '@/components/LanguageProvider';
import { TIPI_SPOT } from '@/lib/constants';
import { miniatura } from '@/lib/immagini';
import { CARD_PHOTO, PAGE_PHOTO } from '@/components/FastPhoto';
import type { SpotMapPin } from '@/lib/types';

interface Props {
  spot: SpotMapPin;
  cover?: string;
  distance: string | null;
  favorite: boolean;
  onToggleFavorite: () => void;
  onOpen: () => void;
  onClose: () => void;
}

/** Telefono: la scheda che compare toccando un pin. La mappa resta visibile e
 *  un tocco sulla scheda porta dritto alla pagina dello spot. */
export default function MapSpotCard({ spot, cover, distance, favorite, onToggleFavorite, onOpen, onClose }: Props) {
  const { text } = useLanguage();
  const place = [spot.city && spot.city.charAt(0).toUpperCase() + spot.city.slice(1), distance].filter(Boolean).join(' · ');
  /* La pagina si apre subito: intanto che si guarda la scheda arrivano la
     pagina (prefetch sotto) e la sua foto. Chi risparmia dati non paga nulla. */
  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!cover || saveData) return;
    const timer = setTimeout(() => { new Image().src = miniatura(cover, PAGE_PHOTO)!; }, 250);
    return () => clearTimeout(timer);
  }, [cover]);
  return (
    <section className="cm-map-card" aria-label={text('Spot selezionato', 'Selected spot')}>
      <Link className="cm-map-card-link" href={`/map/spot/${spot.slug}`} prefetch onClick={onOpen}>
        <span className="cm-map-card-photo">
          {cover ? <img key={cover} src={miniatura(cover, CARD_PHOTO)} alt="" /> : <MapIcon name="photo" size={24} />}
        </span>
        <span className="cm-map-card-copy" aria-live="polite">
          <span className="cm-category"><MapIcon name={spot.type} size={16} />{TIPI_SPOT[spot.type].label}</span>
          <strong>{spot.name}</strong>
          {place && <span className="cm-map-card-place">{place}</span>}
          <span className="cm-map-card-open">{text('Apri spot', 'Open spot')} <MapIcon name="arrow" size={16} /></span>
        </span>
      </Link>
      <div className="cm-map-card-actions">
        <button type="button" onClick={onClose} aria-label={text('Chiudi scheda', 'Close card')}><MapIcon name="close" size={20} /></button>
        <button type="button" onClick={onToggleFavorite} aria-pressed={favorite} aria-label={favorite ? text('Rimuovi dai preferiti', 'Remove from favorites') : text('Aggiungi ai preferiti', 'Save to favorites')}><MapIcon name="heart" size={20} filled={favorite} /></button>
      </div>
    </section>
  );
}
