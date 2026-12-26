'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

/**
 * Il codice dell'email vale una volta sola. Con un doppio tocco partivano due
 * invii: il primo riusciva, il secondo trovava il codice già usato e il rider
 * finiva sulla pagina di errore. Qui passa solo il primo.
 */
export default function AuthConfirmForm({ token, type, next, label }: { token: string; type: string; next: string; label: string }) {
  const sent = useRef(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    // Tornando indietro il browser può ripristinare la pagina col pulsante bloccato.
    const reset = (event: PageTransitionEvent) => { if (event.persisted) { sent.current = false; setSending(false); } };
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (sent.current) { event.preventDefault(); return; }
    sent.current = true;
    setSending(true);
  };

  return <form method="post" action="/auth/callback" onSubmit={onSubmit}><input type="hidden" name="token_hash" value={token}/><input type="hidden" name="type" value={type}/><input type="hidden" name="next" value={next}/><button className="btn-primary" type="submit" disabled={sending}>{sending ? 'Un attimo…' : label}</button></form>;
}
