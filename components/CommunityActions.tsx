'use client';

import { useState } from 'react';
import MapIcon from './MapIcon';
import SubmitEventModal from './SubmitEventModal';
import SubmitNewsModal from './SubmitNewsModal';
import SubmitRequestModal from './SubmitRequestModal';
import styles from './SecondaryPage.module.css';

function ActionButton({ icon, label, Modal }: {
  icon: string; label: string; Modal: (props: { open: boolean; onClose: () => void }) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={styles.action} onClick={() => setOpen(true)}>
        <MapIcon name={icon} size={18} /> {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export const ProponiEventoBtn = () => <ActionButton icon="calendar" label="Proponi un evento" Modal={SubmitEventModal} />;
export const ScriviPostBtn = () => <ActionButton icon="message" label="Scrivi un post" Modal={SubmitNewsModal} />;
export const CercaSpotBtn = () => <ActionButton icon="search" label="Chiedi uno spot" Modal={SubmitRequestModal} />;
