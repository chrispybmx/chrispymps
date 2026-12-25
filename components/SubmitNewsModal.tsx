'use client';

import { useState } from 'react';
import { useUser } from '@/hooks/useUser';
import { useToast } from './Toast';
import SubmitSheet, { SheetField, SheetInput, inputClass } from './SubmitSheet';
import ImageUploadField from './ImageUploadField';

interface Props { open: boolean; onClose: () => void }

export default function SubmitNewsModal({ open, onClose }: Props) {
  const user = useUser();
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [tags, setTags] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!user || !title.trim() || !body.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/submit-news', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          cover_url: coverUrl.trim() || undefined,
          link_url: linkUrl.trim() || undefined,
          tags: tags.trim() || undefined,
          access_token: user.accessToken,
        }),
      });
      const j = await res.json();
      if (j.ok) {
        toast(j.message, 'success');
        setTitle(''); setBody(''); setCoverUrl(''); setLinkUrl(''); setTags('');
        onClose();
      } else toast(j.error ?? 'Invio non riuscito. Riprova.', 'error');
    } catch { toast('Errore di rete. Quello che hai scritto è ancora qui: riprova.', 'error'); }
    finally { setSubmitting(false); }
  };

  return (
    <SubmitSheet open={open} onClose={onClose} title="Scrivi un post" username={user?.username ?? null}
      signInText="Accedi per scrivere un post." canSubmit={title.trim().length >= 3 && body.trim().length >= 10} submitting={submitting}
      submitLabel="Invia il post" note="Compare nella pagina dopo l'approvazione" onSubmit={() => void handleSubmit()}>
      <SheetInput label="Titolo" value={title} onValue={setTitle} maxLength={200} />
      <SheetField label="Testo" hint={`Almeno 10 caratteri. Puoi usare # per i titoli, **grassetto** e - per le liste. ${body.length.toLocaleString('it-IT')} / 50.000`}>
        {id => <textarea id={id} className={inputClass} value={body} onChange={e => setBody(e.target.value)} rows={8} maxLength={50000} />}
      </SheetField>
      <ImageUploadField label="Foto di copertina" value={coverUrl} onChange={setCoverUrl} accessToken={user?.accessToken ?? ''} purpose="news" />
      <SheetInput label="Link a un video o a un sito" optional inputMode="url" value={linkUrl} onValue={setLinkUrl} placeholder="https://" maxLength={500} />
      <SheetInput label="Tag, separati da virgola" optional value={tags} onValue={setTags} placeholder="bmx, street, video" maxLength={200} />
    </SubmitSheet>
  );
}
