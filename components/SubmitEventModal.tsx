'use client';

import { useState } from 'react';
import { useUser } from '@/hooks/useUser';
import { useToast } from './Toast';
import SubmitSheet, { SheetField, SheetInput, inputClass } from './SubmitSheet';
import ImageUploadField from './ImageUploadField';

interface Props { open: boolean; onClose: () => void }

export default function SubmitEventModal({ open, onClose }: Props) {
  const user = useUser();
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [location, setLocation] = useState('');
  const [city, setCity] = useState('');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!user || !title.trim() || !date) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/submit-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          event_date: date,
          location: location.trim() || undefined,
          city: city.trim() || undefined,
          description: description.trim() || undefined,
          link_url: linkUrl.trim() || undefined,
          cover_url: coverUrl || undefined,
          access_token: user.accessToken,
        }),
      });
      const j = await res.json();
      if (j.ok) {
        toast(j.message, 'success');
        setTitle(''); setDate(''); setLocation(''); setCity(''); setDescription(''); setLinkUrl(''); setCoverUrl('');
        onClose();
      } else toast(j.error ?? 'Invio non riuscito. Riprova.', 'error');
    } catch { toast('Errore di rete. Quello che hai scritto è ancora qui: riprova.', 'error'); }
    finally { setSubmitting(false); }
  };

  return (
    <SubmitSheet open={open} onClose={onClose} title="Proponi un evento" username={user?.username ?? null}
      signInText="Accedi per proporre un evento." canSubmit={title.trim().length >= 3 && !!date} submitting={submitting}
      submitLabel="Invia la proposta" note="Compare nel calendario dopo l'approvazione" onSubmit={() => void handleSubmit()}>
      <SheetInput label="Titolo" value={title} onValue={setTitle} placeholder="BMX Jam Bologna" maxLength={150} />
      <SheetInput label="Data" type="date" value={date} onValue={setDate} />
      <SheetInput label="Luogo" optional value={location} onValue={setLocation} placeholder="Skatepark via Roma" maxLength={200} />
      <SheetInput label="Città" optional value={city} onValue={setCity} placeholder="Bologna" maxLength={60} />
      <SheetField label="Descrizione" optional>
        {id => <textarea id={id} className={inputClass} value={description} onChange={e => setDescription(e.target.value)} rows={3} maxLength={2000} />}
      </SheetField>
      <ImageUploadField label="Locandina" value={coverUrl} onChange={setCoverUrl} accessToken={user?.accessToken ?? ''} purpose="event" />
      <SheetInput label="Link per iscrizione o info" optional inputMode="url" value={linkUrl} onValue={setLinkUrl} placeholder="https://" maxLength={500} />
    </SubmitSheet>
  );
}
