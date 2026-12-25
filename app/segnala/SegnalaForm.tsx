'use client';

import Link from 'next/link';
import { useState } from 'react';
import { inputClass, SheetField, SheetInput } from '@/components/SubmitSheet';
import { LINKS } from '@/lib/constants';
import { REPORT_REASONS } from '@/lib/report';

export default function SegnalaForm({ initialUrl }: { initialUrl: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [goodFaith, setGoodFaith] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    if (!url.trim()) return setError('Incolla il link della pagina.');
    if (!reason) return setError('Scegli il motivo.');
    if (details.trim().length < 10) return setError('Spiega cosa non va in almeno 10 caratteri.');
    if (!goodFaith) return setError('Conferma che le informazioni sono vere.');
    setSending(true); setError('');
    try {
      const res = await fetch('/api/flag', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, reason, details, reporter_name: name.trim() || undefined, reporter_email: email.trim() || undefined, good_faith: true }),
      });
      const json = await res.json();
      if (json.ok) setSent(true); else setError(json.error ?? 'Non è andata. Riprova.');
    } catch { setError('Errore di rete. Riprova.'); }
    finally { setSending(false); }
  };

  if (sent) return (
    <div role="status" style={{ maxWidth: 560, lineHeight: 1.6 }}>
      <h2 style={{ font: 'var(--type-section)', margin: '0 0 8px' }}>Segnalazione ricevuta</h2>
      <p style={{ margin: '0 0 20px' }}>La leggo io. {email.trim() ? `Ti scrivo a ${email.trim()} per dirti cosa ho deciso.` : 'Non hai lasciato un’email, quindi non posso dirti com’è finita.'}</p>
      <Link href="/map" className="btn-primary" style={{ textDecoration: 'none' }}>Torna alla mappa</Link>
    </div>
  );

  return (
    <form onSubmit={submit} onChange={() => setError('')} noValidate style={{ display: 'grid', gap: 20, maxWidth: 560 }}>
      <SheetInput label="Link della pagina" value={url} onValue={setUrl} placeholder="/map/spot/nome-spot" maxLength={500} />
      <SheetField label="Motivo">
        {id => <select id={id} className={inputClass} value={reason} onChange={e => setReason(e.target.value)}>
          <option value="">Scegli</option>
          {REPORT_REASONS.map(item => <option key={item} value={item}>{item}</option>)}
        </select>}
      </SheetField>
      <SheetField label="Cosa non va" hint="Indica quale foto o commento e perché. Se la foto è tua, scrivi dove si trova l’originale.">
        {id => <textarea id={id} className={inputClass} rows={5} maxLength={2000} value={details} onChange={e => setDetails(e.target.value)} />}
      </SheetField>
      <SheetInput label="Nome" optional value={name} onValue={setName} autoComplete="name" maxLength={100} />
      <SheetField label="Email" optional hint="Serve solo per rispondere a questa segnalazione.">
        {id => <input id={id} type="email" autoComplete="email" className={inputClass} value={email} onChange={e => setEmail(e.target.value)} maxLength={254} />}
      </SheetField>
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 12, lineHeight: 1.5, cursor: 'pointer' }}>
        <input type="checkbox" checked={goodFaith} onChange={e => setGoodFaith(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0, accentColor: 'var(--orange)' }} />
        <span>Per quanto ne so, le informazioni sono vere e complete.</span>
      </label>
      {error && <p role="alert" style={{ margin: 0, color: '#ff8d7a' }}>{error}</p>}
      <button type="submit" className="btn-primary" disabled={sending} style={{ justifyContent: 'center' }}>{sending ? 'Invio…' : 'Invia segnalazione'}</button>
      <p style={{ margin: 0, color: 'var(--gray-400)', fontSize: '.9375rem', lineHeight: 1.6 }}>
        Se preferisci, <a href={LINKS.mailContact} style={{ color: 'var(--orange)' }}>scrivimi per email</a>. Come uso i dati è nella <Link href="/privacy" style={{ color: 'var(--orange)' }}>privacy policy</Link>. Se qualcuno è in pericolo, chiama il 112.
      </p>
    </form>
  );
}
