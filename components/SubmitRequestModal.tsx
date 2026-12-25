'use client';

import { useState } from 'react';
import { useUser } from '@/hooks/useUser';
import { useToast } from './Toast';
import SubmitSheet, { SheetField, SheetInput, inputClass } from './SubmitSheet';

interface Props { open: boolean; onClose: () => void }

export default function SubmitRequestModal({ open, onClose }: Props) {
  const user = useUser();
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [city, setCity] = useState('');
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
          tags: tags.trim() || 'cerca-spot',
          post_type: 'request',
          request_city: city.trim() || undefined,
          access_token: user.accessToken,
        }),
      });
      const j = await res.json();
      if (j.ok) {
        toast(j.message, 'success');
        setTitle(''); setBody(''); setCity(''); setTags('');
        onClose();
      } else toast(j.error ?? 'Invio non riuscito. Riprova.', 'error');
    } catch { toast('Errore di rete. Quello che hai scritto è ancora qui: riprova.', 'error'); }
    finally { setSubmitting(false); }
  };

  return (
    <SubmitSheet open={open} onClose={onClose} title="Chiedi uno spot" username={user?.username ?? null}
      signInText="Accedi per chiedere aiuto alla community." canSubmit={title.trim().length >= 3 && body.trim().length >= 10} submitting={submitting}
      submitLabel="Invia la richiesta" note="Compare nella pagina dopo l'approvazione" onSubmit={() => void handleSubmit()}>
      <SheetInput label="Cosa cerchi" value={title} onValue={setTitle} placeholder="Ledge di marmo basso a Verona sud" maxLength={200} />
      <SheetInput label="Città o zona" optional value={city} onValue={setCity} placeholder="Torino centro" maxLength={100} />
      <SheetField label="Dettagli" hint="Almeno 10 caratteri: tipo di spot, superficie, livello, quando ci vai.">
        {id => <textarea id={id} className={inputClass} value={body} onChange={e => setBody(e.target.value)} rows={5} maxLength={5000} />}
      </SheetField>
      <SheetInput label="Tag" optional value={tags} onValue={setTags} placeholder="ledge, marmo, street" maxLength={200} />
    </SubmitSheet>
  );
}
