'use client';

import { useState, useEffect } from 'react';
import { useUser } from '@/hooks/useUser';
import { requestSignIn } from '@/lib/auth-navigation';
import { inputClass } from './SubmitSheet';
import page from './SecondaryPage.module.css';
import { useToast } from './Toast';

interface Comment {
  id: string;
  username: string;
  text: string;
  created_at: string;
  parent_id?: string | null;
  likes_count: number;
}

interface Props {
  newsId: string;
  newsSlug: string;
}

export default function NewsComments({ newsId, newsSlug }: Props) {
  const user = useUser();
  const { toast } = useToast();
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Load comments
  useEffect(() => {
    fetch(`/api/comments/${newsSlug}?type=news`)
      .then(r => r.json())
      .then(j => { if (j.ok) setComments(j.data ?? []); setLoadError(!j.ok); })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, [newsSlug, attempt]);

  const handleSend = async () => {
    if (!user || !text.trim()) return;
    setSending(true);
    try {
      const res = await fetch(`/api/comments/${newsSlug}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.accessToken}`,
        },
        body: JSON.stringify({ text: text.trim(), news_id: newsId }),
      });
      const j = await res.json();
      if (j.ok) {
        setComments(prev => [j.data, ...prev]);
        setText('');
        toast('Commento pubblicato', 'success');
      } else {
        toast(j.error || 'Commento non inviato. Riprova.', 'error');
      }
    } catch {
      toast('Errore di rete. Il testo è ancora qui: riprova.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className={page.section} aria-labelledby="news-comments">
      <h2 id="news-comments" className={page.sectionHeading}>Commenti<span>{comments.length || ''}</span></h2>

      {user ? (
        <form style={{ display: 'grid', justifyItems: 'end', gap: 8, margin: '20px 0' }} onSubmit={event => { event.preventDefault(); void handleSend(); }}>
          <textarea className={inputClass} value={text} onChange={e => setText(e.target.value)} aria-label={`Commenta come @${user.username}`} placeholder={`Commenta come @${user.username}`} maxLength={500} rows={3} />
          <button type="submit" className="btn-primary" disabled={!text.trim() || sending}>{sending ? 'Invio…' : 'Pubblica'}</button>
        </form>
      ) : (
        <p style={{ margin: '12px 0' }}>
          <button type="button" className={page.action} onClick={requestSignIn}>Accedi per commentare</button>
        </p>
      )}

      {loading ? <p className={page.rowMeta} role="status">Caricamento…</p>
        : loadError ? (
          <p role="alert">Commenti non caricati. <button type="button" className="btn-ghost" style={{ color: 'var(--orange)' }} onClick={() => { setLoading(true); setAttempt(value => value + 1); }}>Riprova</button></p>
        ) : comments.length === 0 ? <p className={page.rowMeta}>Nessun commento.</p>
        : (
          <ul className={page.list}>
            {comments.map(c => (
              <li key={c.id} style={{ padding: '14px 0' }}>
                <span className={page.rowMeta} style={{ margin: 0 }}>
                  @{c.username} · {new Date(c.created_at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
                <p style={{ margin: '4px 0 0', lineHeight: 1.6, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{c.text}</p>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
