'use client';

import { useState } from 'react';
import type { SpotCondition } from '@/lib/types';
import AddPhotoModal from './AddPhotoModal';
import MapIcon from './MapIcon';
import { useLanguage } from './LanguageProvider';
import StatusConfirmModal from './StatusConfirmModal';

interface Props {
  spotId: string;
  spotName: string;
  currentCondition: SpotCondition;
  photoCount: number;
  streetViewCover?: boolean;
}

export default function SpotContributeCTA({ spotId, spotName, currentCondition, photoCount, streetViewCover = false }: Props) {
  const { text } = useLanguage();
  const [photoOpen, setPhotoOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);

  return (
    <>
      <section className="cm-detail-contribute" aria-labelledby="contribute-title">
        <h2 id="contribute-title">{text('Ci sei stato?', 'Been there?')}</h2>
        <p>{photoCount === 0
          ? text('Questo spot non ha ancora foto: la tua aiuta chi arriva dopo.', 'This spot has no photos yet: yours helps the next rider.')
          : streetViewCover
            ? text('La copertina arriva da Street View: una foto dal posto vale di più.', 'The cover is from Street View: a photo from the spot is better.')
            : text('Aiuta chi arriva dopo di te.', 'Help the next rider.')}</p>
        <div className="cm-detail-secondary">
          <button type="button" className="cm-detail-btn" onClick={() => setPhotoOpen(true)}><MapIcon name="photo" /> {text('Aggiungi foto', 'Add photos')}</button>
          <button type="button" className="cm-detail-btn" onClick={() => setStatusOpen(true)}>{text('Segnala problema', 'Report a problem')}</button>
        </div>
      </section>

      <AddPhotoModal
        open={photoOpen}
        onClose={() => setPhotoOpen(false)}
        spotId={spotId}
        spotName={spotName}
      />

      <StatusConfirmModal
        open={statusOpen}
        onClose={() => setStatusOpen(false)}
        spotId={spotId}
        spotName={spotName}
        currentCondition={currentCondition}
      />
    </>
  );
}
