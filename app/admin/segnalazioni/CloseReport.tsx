'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { inputClass, SheetField } from '@/components/SubmitSheet';

export default function CloseReport({ id, hasEmail }: { id: string; hasEmail: boolean }) {
  const router = useRouter();
  const [outcome, setOutcome] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const close = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      const res = await fetch('/api/admin/flags', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, outcome }) });
      const json = await res.json();
      if (!json.ok) setMessage(json.error ?? 'Non è andata. Riprova.');
      else if (json.warning) setMessage(json.warning);
      else router.refresh();
    } catch { setMessage('Errore di rete. Riprova.'); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={close} style={{ display: 'grid', gap: 12, maxWidth: 560 }}>
      <SheetField label="Cosa hai deciso e perché">
        {field => <textarea id={field} className={inputClass} rows={3} maxLength={1000} value={outcome} onChange={e => setOutcome(e.target.value)} />}
      </SheetField>
      {message && <p role="alert" style={{ margin: 0 }}>{message}</p>}
      <button className="btn-primary" disabled={busy || outcome.trim().length < 5} style={{ justifySelf: 'start' }}>{busy ? 'Invio…' : hasEmail ? 'Chiudi e rispondi' : 'Chiudi'}</button>
    </form>
  );
}
