'use client';

import { useId, useRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { requestSignIn } from '@/lib/auth-navigation';
import MapIcon from './MapIcon';
import styles from './SubmitSheet.module.css';

export const inputClass = styles.input;

/** Pannello comune ai moduli «proponi evento», «scrivi post» e «chiedi uno spot». */
export default function SubmitSheet({ open, onClose, title, username, signInText, canSubmit, submitting, submitLabel, note, onSubmit, children }: {
  open: boolean; onClose: () => void; title: string;
  /** null = non autenticato: si mostra l'invito ad accedere al posto del modulo. */
  username: string | null; signInText: string;
  canSubmit: boolean; submitting: boolean; submitLabel: string; note: string;
  onSubmit: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogFocus(open, ref as React.RefObject<HTMLElement>, onClose);
  if (!open) return null;

  return (
    <>
      <div className={styles.backdrop} onClick={onClose} />
      <div ref={ref} className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className={styles.header}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" onClick={onClose} className="btn-ghost" aria-label="Chiudi"><MapIcon name="close" size={20} /></button>
        </div>
        {username === null ? (
          <div className={`${styles.body} ${styles.signIn}`}>
            <p>{signInText}</p>
            <button type="button" className="btn-primary" onClick={() => { onClose(); requestSignIn(); }}>Accedi</button>
          </div>
        ) : (
          <form className={styles.body} noValidate onSubmit={event => { event.preventDefault(); if (canSubmit && !submitting) onSubmit(); }}>
            <p className={styles.author}>Pubblichi come <strong>@{username}</strong></p>
            {children}
            <button type="submit" className={`btn-primary ${styles.submit}`} disabled={!canSubmit || submitting}>
              {submitting ? 'Invio…' : submitLabel}
            </button>
            <p className={styles.note}>{note}</p>
          </form>
        )}
      </div>
    </>
  );
}

export function SheetField({ label, optional, hint, children }: {
  label: string; optional?: boolean; hint?: string; children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={styles.label}>{label}{optional && <span> (facoltativo)</span>}</label>
      {children(id)}
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  );
}

export function SheetInput({ label, optional, onValue, ...input }: {
  label: string; optional?: boolean; onValue: (value: string) => void;
} & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <SheetField label={label} optional={optional}>
      {id => <input type="text" {...input} id={id} className={styles.input} onChange={event => onValue(event.target.value)} />}
    </SheetField>
  );
}
