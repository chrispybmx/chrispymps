'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

type ToastType = 'success' | 'error' | 'info';
interface Toast { id: number; message: string; type: ToastType }
interface ToastCtx { toast: (message: string, type?: ToastType) => void }

const Ctx = createContext<ToastCtx>({ toast: () => {} });

export function useToast() { return useContext(Ctx); }

/* Gli errori restano di piu': spesso dicono cosa fare. */
const DURATION: Record<ToastType, number> = { success: 3500, info: 4000, error: 7000 };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => setToasts(prev => prev.filter(t => t.id !== id)), []);
  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = ++nextId.current;
    setToasts(prev => [...prev.slice(-4), { id, message, type }]);
    setTimeout(() => dismiss(id), DURATION[type]);
  }, [dismiss]);
  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {/* Il contenitore esiste sempre: una regione live creata insieme al messaggio
          non viene annunciata dagli screen reader. */}
      <div className="cm-toasts" role="status" aria-live="polite">
        {toasts.map(t => (
          <button key={t.id} type="button" className="cm-toast" data-type={t.type} onClick={() => dismiss(t.id)}>{t.message}</button>
        ))}
      </div>
    </Ctx.Provider>
  );
}
