'use client';

import MapIcon from '@/components/MapIcon';
import { formatEventRange, isEventPast, todayInRome } from '@/lib/event-dates';
import { useState, useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import AdminProductMetrics from '@/components/AdminProductMetrics';
import AdminCard from '@/components/AdminCard';
import { compressImage } from '@/lib/compress-image';
import AdminImportKML from '@/components/AdminImportKML';
import type { Spot, SpotType } from '@/lib/types';
import { TIPI_SPOT, CITTA_ITALIANE } from '@/lib/constants';
import AdminApprovati from '@/components/AdminApprovati';
import AdminContesti from '@/components/AdminContesti';
import { photoCheckLabel, type PhotoCheck } from '@/lib/photo-check';

type Tab = 'pending' | 'contesti' | 'approvati' | 'all' | 'photos' | 'import' | 'stats' | 'events' | 'news' | 'comments' | 'users' | 'numeri';

interface AdminComment {
  id: string;
  username: string;
  text: string;
  created_at: string;
  spot_id: string;
  spots?: { name: string; slug: string; city?: string } | null;
}

interface AdminUser {
  id:               string;
  username:         string;
  bio?:             string | null;
  instagram_handle?: string | null;
  created_at:       string;
  spot_count:       number;
  pending_spots:    number;
  comment_count:    number;
}

interface AdminDashboardProps {
  initialSpots: Spot[];
  photoChecks?: Record<string, PhotoCheck[]>;
}

const TONE_COLOR = { ok: '#4caf50', warn: 'var(--orange)', neutral: '#8a8580' } as const;

/** Indizio sulla posizione delle foto: visibile solo qui, mai al pubblico. */
function PhotoCheckBadges({ checks }: { checks?: PhotoCheck[] }) {
  if (!checks?.length) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '0 0 6px' }}>
      {checks.map((c, i) => {
        const l = photoCheckLabel(c);
        return (
          <span key={i} title={c.taken_at ? `Scattata il ${new Date(c.taken_at).toLocaleDateString('it-IT')}` : undefined}
            style={{ fontSize: 12, padding: '3px 8px', borderRadius: 999, border: `1px solid ${TONE_COLOR[l.tone]}`, color: TONE_COLOR[l.tone] }}>
            {checks.length > 1 ? `Foto ${i + 1}: ` : ''}{l.text}
          </span>
        );
      })}
    </div>
  );
}

/* ─── Event / News types ─── */
interface AdminEvent {
  id: string;
  title: string;
  description?: string;
  location?: string;
  city?: string;
  event_date: string;
  cover_url?: string;
  link_url?: string;
  status: string;
  moderation_status?: string;
  submitted_by_username?: string | null;
  source_aggregator?: string | null;
  source_url?: string | null;
  scraped_at?: string | null;
  spot_id?: string | null;
  spot?: { name: string; slug: string } | null;
}

interface SpotOption {
  id: string;
  name: string;
  slug: string;
  city?: string;
}

interface AdminNews {
  id: string;
  title: string;
  excerpt?: string;
  body?: string;
  cover_url?: string;
  tags?: string;
  status: string;
  published_at?: string;
  created_at: string;
  extra_photos_text?: string;
  news_photos?: { id: string; url: string; position: number; caption?: string | null }[];
  post_type?: string;
  request_city?: string;
  request_resolved?: boolean;
}

const EMPTY_EVENT: Omit<AdminEvent, 'id'> = {
  title: '', description: '', location: '', city: '', event_date: '', cover_url: '', link_url: '', status: 'published', spot_id: null, spot: null,
};

/**
 * Ordina gli eventi mettendo in cima quelli proposti dagli utenti
 * (moderation_status='pending') così l'admin li nota subito.
 * Dopo, ordina per data crescente come prima.
 */
function sortEventsByPriority(list: AdminEvent[]): AdminEvent[] {
  // Gli scartati dello scraper restano nel database solo per non farli tornare.
  return list.filter(e => !(e.scraped_at && e.moderation_status === 'rejected')).sort((a, b) => {
    const aPending = a.moderation_status === 'pending' ? 1 : 0;
    const bPending = b.moderation_status === 'pending' ? 1 : 0;
    if (aPending !== bPending) return bPending - aPending;
    return new Date(a.event_date).getTime() - new Date(b.event_date).getTime();
  });
}
const EMPTY_NEWS: Omit<AdminNews, 'id' | 'created_at'> = {
  title: '', excerpt: '', body: '', cover_url: '', tags: '', status: 'published',
};

/* ─── Shared field style ─── */
const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box',
  background: 'var(--gray-800)', border: '1px solid var(--gray-700)',
  borderRadius: 4, color: 'var(--bone)', fontFamily: 'var(--font-mono)',
  fontSize: 14, padding: '8px 10px',
};
const labelStyle: React.CSSProperties = {
  fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)',
  display: 'block', marginBottom: 4,
};

const LOAD_ERROR = 'Caricamento non riuscito. Riapri la scheda per riprovare.';

/** Richiesta admin che non lancia mai: senza rete i pulsanti restavano bloccati su «…». */
async function sendJson(url: string, init: RequestInit): Promise<any> {
  try { return await (await fetch(url, init)).json(); }
  catch { return { ok: false, error: 'Errore di rete. Riprova.' }; }
}

/** Il motivo e' obbligatorio: lo controlla il server e lo spedisce a chi ha pubblicato. */
const askReason = (title: string) => window.prompt(`${title}\n\nMotivo (arriva per email a chi ha pubblicato):`);
const withWarning = (message: string, warning?: string) => warning ? `${message} Attenzione: ${warning}.` : message;

export default function AdminDashboard({ initialSpots, photoChecks = {} }: AdminDashboardProps) {
  const router = useRouter();
  const [tab, setTab]     = useState<Tab>('pending');
  /* Numeri: si caricano solo quando apri la scheda. */
  const [numeri, setNumeri] = useState<Record<string, any> | null>(null);
  const [pending,   setPending] = useState<Spot[]>(initialSpots);
  const [allSpots,  setAllSpots] = useState<Spot[]>([]);
  const [loadingAll, setLoadingAll] = useState(false);
  const [loadingPending, setLoadingPending] = useState(false);
  const [loading,   setLoading] = useState<string | null>(null);
  const [msg,       setMsg]     = useState<string | null>(null);
  const [filterType, setFilterType] = useState<SpotType | 'all'>('all');
  const [filterCity, setFilterCity] = useState('');

  /* ── Events state ── */
  const [events, setEvents]         = useState<AdminEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [editingEvent, setEditingEvent]   = useState<(Partial<AdminEvent> & { id?: string }) | null>(null);
  const [savingEvent, setSavingEvent]     = useState(false);

  /* ── News state ── */
  const [newsList, setNewsList]       = useState<AdminNews[]>([]);
  const [loadingNews, setLoadingNews] = useState(false);
  const [editingNews, setEditingNews] = useState<(Partial<AdminNews> & { id?: string }) | null>(null);
  const [savingNews, setSavingNews]   = useState(false);

  /* ── Comments state ── */
  const [adminComments, setAdminComments] = useState<AdminComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);

  /* ── Users state ── */
  const [adminUsers, setAdminUsers]       = useState<AdminUser[]>([]);
  const [loadingUsers, setLoadingUsers]   = useState(false);
  const [userSearch, setUserSearch]       = useState('');

  /* ── Pending photos state ── */
  interface PendingPhoto { id: string; spot_id: string; url: string; uploaded_by: string; created_at: string; spots?: { name: string; slug: string; city?: string } }
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  /* ── Load all spots ── */
  useEffect(() => {
    if (tab !== 'all' && tab !== 'stats') return;
    if (allSpots.length > 0) return;
    setLoadingAll(true);
    fetch('/api/admin/all-spots')
      .then(r => r.json())
      .then(j => { if (j.ok) setAllSpots(j.data); else showMsg(j.error ?? LOAD_ERROR); })
      .catch(() => showMsg(LOAD_ERROR))
      .finally(() => setLoadingAll(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- allSpots.length is a fetch guard, adding it would cause infinite loop
  }, [tab]);

  /* ── Load events ── */
  useEffect(() => {
    if (tab !== 'numeri' || numeri) return;
    fetch('/api/admin/numeri')
      .then(r => r.json())
      .then(j => { if (j.ok) setNumeri(j.data); else showMsg(j.error ?? LOAD_ERROR); })
      .catch(() => showMsg(LOAD_ERROR));
  }, [tab, numeri]);

  useEffect(() => {
    if (tab !== 'events') return;
    if (events.length > 0) return;
    setLoadingEvents(true);
    fetch('/api/admin/events')
      .then(r => r.json())
      .then(j => { if (j.ok) setEvents(sortEventsByPriority(j.data as AdminEvent[])); else showMsg(j.error ?? LOAD_ERROR); })
      .catch(() => showMsg(LOAD_ERROR))
      .finally(() => setLoadingEvents(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- events.length is a fetch guard
  }, [tab]);

  /* ── Load news ── */
  useEffect(() => {
    if (tab !== 'news') return;
    if (newsList.length > 0) return;
    setLoadingNews(true);
    fetch('/api/admin/news')
      .then(r => r.json())
      .then(j => { if (j.ok) setNewsList(j.data); else showMsg(j.error ?? LOAD_ERROR); })
      .catch(() => showMsg(LOAD_ERROR))
      .finally(() => setLoadingNews(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- newsList.length is a fetch guard
  }, [tab]);

  /* ── Load comments ── */
  useEffect(() => {
    if (tab !== 'comments') return;
    setLoadingComments(true);
    fetch('/api/admin/comments')
      .then(r => r.json())
      .then(j => { if (j.ok) setAdminComments(j.data); else showMsg(j.error ?? LOAD_ERROR); })
      .catch(() => showMsg(LOAD_ERROR))
      .finally(() => setLoadingComments(false));
  }, [tab]);

  /* ── Load pending photos ── */
  useEffect(() => {
    if (tab !== 'photos') return;
    setLoadingPhotos(true);
    fetch('/api/admin/pending-photos')
      .then(r => r.json())
      .then(j => { if (j.ok) setPendingPhotos(j.data); else showMsg(j.error ?? LOAD_ERROR); })
      .catch(() => showMsg(LOAD_ERROR))
      .finally(() => setLoadingPhotos(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const handlePhotoAction = async (photoId: string, action: 'approve' | 'reject') => {
    const reason = action === 'reject' ? askReason('Rifiutare questa foto?') : undefined;
    if (reason === null) return;
    try {
      const res = await fetch('/api/admin/pending-photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photo_id: photoId, action, reason }),
      });
      const j = await res.json();
      if (j.ok) {
        setPendingPhotos(prev => prev.filter(p => p.id !== photoId));
        showMsg(j.message);
        return;
      }

      /* Il ramo di errore non esisteva: quando la risposta non era ok non
         succedeva NULLA — nessun messaggio, la foto restava in elenco, e
         l'admin non capiva perche' il bottone non facesse niente.
         Ora conta, perche' la rotta risponde 409 quando qualcun altro ha gia'
         deciso: in quel caso la foto va tolta dall'elenco, che e' vecchio. */
      showMsg(j.error ?? 'Non è andata. Riprova.');
      if (res.status === 409) {
        setPendingPhotos(prev => prev.filter(p => p.id !== photoId));
      }
    } catch { showMsg('Errore di rete. Riprova.'); }
  };

  /* ── Load users ── */
  useEffect(() => {
    if (tab !== 'users') return;
    if (adminUsers.length > 0) return;
    setLoadingUsers(true);
    fetch('/api/admin/users')
      .then(r => r.json())
      .then(j => { if (j.ok) setAdminUsers(j.data); else showMsg(j.error ?? LOAD_ERROR); })
      .catch(() => showMsg(LOAD_ERROR))
      .finally(() => setLoadingUsers(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- adminUsers.length is a fetch guard
  }, [tab]);

  /* ── User moderation actions ── */
  const handleDeleteUserComments = useCallback(async (username: string) => {
    const reason = askReason(`Eliminare tutti i commenti di @${username}?`);
    if (reason === null) return;
    const json = await sendJson('/api/admin/users', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, action: 'delete_comments', reason }) });
    if (json.ok) {
      setAdminUsers(prev => prev.map(u => u.username === username ? { ...u, comment_count: 0 } : u));
      setAdminComments(prev => prev.filter(c => c.username !== username));
      showMsg(withWarning(`Commenti di @${username} eliminati.`, json.warning));
    } else { showMsg(json.error ?? 'Operazione non riuscita. Riprova.'); }
  }, []);

  const handleSuspendUser = useCallback(async (username: string) => {
    const reason = askReason(`Sospendere @${username}?\n\nVerranno eliminati tutti i commenti e gli spot verranno rimessi in attesa di revisione.`);
    if (reason === null) return;
    const json = await sendJson('/api/admin/users', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, action: 'suspend', reason }) });
    if (json.ok) {
      setAdminUsers(prev => prev.map(u => u.username === username ? { ...u, comment_count: 0, pending_spots: u.spot_count } : u));
      setAdminComments(prev => prev.filter(c => c.username !== username));
      showMsg(withWarning(`@${username} sospeso.`, json.warning));
    } else { showMsg(json.error ?? 'Operazione non riuscita. Riprova.'); }
  }, []);

  const handleDeleteComment = useCallback(async (comment: AdminComment) => {
    const reason = askReason(`Eliminare il commento di @${comment.username}?\n\n"${comment.text.slice(0, 80)}${comment.text.length > 80 ? '…' : ''}"`);
    if (reason === null) return;
    const json = await sendJson('/api/admin/comments', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment_id: comment.id, reason }),
    });
    if (json.ok) {
      setAdminComments(prev => prev.filter(c => c.id !== comment.id));
      showMsg(withWarning('Commento eliminato.', json.warning));
    } else {
      showMsg(json.error ?? 'Operazione non riuscita. Riprova.');
    }
  }, []);

  const showMsg = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 4000); };

  /* ── Refresh pending ── */
  const refreshPending = useCallback(() => {
    setLoadingPending(true);
    fetch('/api/admin/all-spots')
      .then(r => r.json())
      .then(j => {
        if (j.ok) setPending((j.data as Spot[]).filter(s => s.status === 'pending'));
        else showMsg(j.error ?? LOAD_ERROR);
      })
      .catch(() => showMsg(LOAD_ERROR))
      .finally(() => setLoadingPending(false));
  }, []);

  /* ── Spot actions ── */
  const handleApprove = useCallback(async (id: string) => {
    setLoading(id);
    const json = await sendJson('/api/admin/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spot_id: id }) });
    if (json.ok) { setPending(s => s.filter(x => x.id !== id)); showMsg('Spot approvato.'); }
    else         { showMsg(json.error ?? 'Operazione non riuscita. Riprova.'); }
    setLoading(null);
  }, []);

  const handleReject = useCallback(async (id: string) => {
    const reason = askReason('Rifiutare questo spot?');
    if (reason === null) return;
    setLoading(id);
    const json = await sendJson('/api/admin/reject', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spot_id: id, reason }) });
    if (json.ok) { setPending(s => s.filter(x => x.id !== id)); showMsg(withWarning('Spot rifiutato.', json.warning)); }
    else         { showMsg(json.error ?? 'Operazione non riuscita. Riprova.'); }
    setLoading(null);
  }, []);

  const handleDelete = useCallback(async (id: string, name: string) => {
    const reason = askReason(`Eliminare definitivamente "${name}"?\nQuesta azione non può essere annullata.`);
    if (reason === null) return;
    setLoading(id);
    const json = await sendJson('/api/admin/delete-spot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spot_id: id, reason }) });
    if (json.ok) {
      setAllSpots(s => s.filter(x => x.id !== id));
      setPending(s => s.filter(x => x.id !== id));
      showMsg(json.warning || 'Spot eliminato.');
    } else { showMsg(json.error ?? 'Operazione non riuscita. Riprova.'); }
    setLoading(null);
  }, []);

  const handleEdit = useCallback((id: string) => router.push(`/admin/${id}`), [router]);

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
  };

  /* ── Events CRUD ── */
  const saveEvent = async () => {
    if (!editingEvent?.title?.trim()) { showMsg('Il titolo è obbligatorio'); return; }
    if (!editingEvent?.event_date)    { showMsg('La data è obbligatoria'); return; }
    setSavingEvent(true);
    const json = await sendJson('/api/admin/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editingEvent) });
    if (json.ok) {
      setEvents([]);   // force reload
      setEditingEvent(null);
      setLoadingEvents(true);
      fetch('/api/admin/events').then(r => r.json()).then(j => { if (j.ok) setEvents(sortEventsByPriority(j.data as AdminEvent[])); else showMsg(j.error ?? LOAD_ERROR); }).catch(() => showMsg(LOAD_ERROR)).finally(() => setLoadingEvents(false));
      showMsg(editingEvent.id ? 'Evento aggiornato.' : 'Evento creato.');
    } else { showMsg(json.error ?? 'Operazione non riuscita. Riprova.'); }
    setSavingEvent(false);
  };

  const decideEvent = async (id: string, action: 'approve' | 'reject') => {
    const json = await sendJson('/api/admin/events', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action }) });
    if (!json.ok) { showMsg(json.error ?? 'Errore'); return; }
    setEvents(s => action === 'reject' ? s.filter(e => e.id !== id)
      : s.map(e => e.id === id ? { ...e, status: 'published', moderation_status: 'published' } : e));
    showMsg(action === 'approve' ? 'Evento pubblicato.' : 'Evento scartato.');
  };

  const deleteEvent = async (id: string, title: string) => {
    const reason = askReason(`Eliminare l'evento "${title}"?`);
    if (reason === null) return;
    const json = await sendJson('/api/admin/events', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, reason }) });
    if (json.ok) { setEvents(s => s.filter(e => e.id !== id)); showMsg(withWarning('Evento eliminato.', json.warning)); }
    else         { showMsg(json.error ?? 'Operazione non riuscita. Riprova.'); }
  };

  /* ── News CRUD ── */
  const saveNews = async () => {
    if (!editingNews?.title?.trim()) { showMsg('Il titolo è obbligatorio'); return; }
    setSavingNews(true);
    const json = await sendJson('/api/admin/news', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editingNews) });
    if (json.ok) {
      setNewsList([]);
      setEditingNews(null);
      setLoadingNews(true);
      fetch('/api/admin/news').then(r => r.json()).then(j => { if (j.ok) setNewsList(j.data); else showMsg(j.error ?? LOAD_ERROR); }).catch(() => showMsg(LOAD_ERROR)).finally(() => setLoadingNews(false));
      showMsg(editingNews.id ? 'Articolo aggiornato.' : 'Articolo creato.');
    } else { showMsg(json.error ?? 'Operazione non riuscita. Riprova.'); }
    setSavingNews(false);
  };

  const deleteNews = async (id: string, title: string) => {
    const reason = askReason(`Eliminare l'articolo "${title}"?`);
    if (reason === null) return;
    const json = await sendJson('/api/admin/news', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, reason }) });
    if (json.ok) { setNewsList(s => s.filter(n => n.id !== id)); showMsg(withWarning('Articolo eliminato.', json.warning)); }
    else         { showMsg(json.error ?? 'Operazione non riuscita. Riprova.'); }
  };

  /* ── Filtri "Tutti" ── */
  const displayAll = allSpots.filter(s => {
    if (filterType !== 'all' && s.type !== filterType) return false;
    if (filterCity && s.city !== filterCity) return false;
    return true;
  });
  const uniqueCities = [...new Set(allSpots.map(s => s.city).filter(Boolean) as string[])].sort();

  /* ── Stats ── */
  const total  = allSpots.length;
  const byType = Object.entries(TIPI_SPOT).map(([type, info]) => ({
    type, info, count: allSpots.filter(s => s.type === type).length,
  })).sort((a, b) => b.count - a.count);
  const byCondition = {
    alive:    allSpots.filter(s => s.condition === 'alive').length,
    bustato:  allSpots.filter(s => s.condition === 'bustato').length,
    demolito: allSpots.filter(s => s.condition === 'demolito').length,
  };

  const TABS: { key: Tab; label: string; badge?: number }[] = [
    { key: 'pending',   label: 'In attesa', badge: pending.length },
    { key: 'approvati', label: 'Approvati' },
    { key: 'contesti',  label: 'Contesti' },
    { key: 'photos',   label: 'Foto', badge: pendingPhotos.length },
    { key: 'all',      label: 'Spot' },
    { key: 'comments', label: 'Commenti' },
    { key: 'users',    label: 'Utenti' },
    { key: 'numeri',   label: 'Numeri' },
    { key: 'events',   label: 'Eventi' },
    { key: 'news',     label: 'News' },
    { key: 'import',   label: 'Importa' },
    { key: 'stats',    label: 'Stats' },
  ];

  return (
    <div style={{ background: 'var(--black)', minHeight: '100dvh', paddingBottom: 40 }}>

      {/* Header sticky */}
      <div style={{
        position: 'sticky', top: 0,
        background: 'rgba(10,10,10,0.97)',
        
        borderBottom: '1px solid var(--gray-700)',
        zIndex: 30,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px 0' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, color: 'var(--orange)' }}>
            Lokals Maps, admin
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {/* Strumento contenuti: descrizioni + video sugli spot (peso SEO) */}
            <Link href="/admin/arricchisci" style={{
              fontFamily: 'var(--font-mono)', fontSize: 12, textDecoration: 'none',
              color: 'var(--orange)', border: '1px solid rgba(255,106,0,0.4)',
              borderRadius: 4, padding: '5px 10px', whiteSpace: 'nowrap',
            }}>
              Arricchisci
            </Link>
            <button onClick={handleLogout} className="btn-ghost" style={{ fontSize: 13 }}>Logout</button>
          </div>
        </div>

        {/* Tab bar */}
        <div style={{ display: 'flex', padding: '0 20px', gap: 2, marginTop: 10, overflowX: 'auto' }}>
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              style={{
                fontFamily: 'var(--font-mono)', fontSize: 12,
                padding: '8px 10px',
                border: `1px solid ${tab === t.key ? 'var(--orange)' : 'var(--gray-700)'}`,
                borderBottom: tab === t.key ? '1px solid var(--black)' : '1px solid var(--gray-700)',
                borderRadius: '4px 4px 0 0',
                background: tab === t.key ? 'var(--black)' : 'transparent',
                color: tab === t.key ? 'var(--orange)' : 'var(--gray-400)',
                cursor: 'pointer', whiteSpace: 'nowrap',
                display: 'flex', alignItems: 'center', gap: 5,
                position: 'relative', bottom: -1,
              }}
            >
              {t.label}
              {t.badge !== undefined && t.badge > 0 && (
                <span style={{ background: 'var(--orange)', color: '#000', borderRadius: 8, padding: '0 5px', fontSize: 12, fontWeight: 600 }}>
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Feedback msg */}
      {msg && (
        <div style={{ margin: '12px 20px', padding: '10px 14px', background: 'var(--gray-800)', border: '1px solid var(--gray-700)', borderRadius: 4, fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--bone)' }}>
          {msg}
        </div>
      )}

      {/* ── TAB: IN ATTESA ── */}
      {tab === 'pending' && (
        <div style={{ padding: '16px 20px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--gray-400)' }}>
              {pending.length} spot in attesa
            </span>
            <button
              onClick={refreshPending}
              disabled={loadingPending}
              className="btn-ghost"
              style={{ fontSize: 12, opacity: loadingPending ? 0.5 : 1 }}
            >
              {loadingPending ? '...' : 'Aggiorna'}
            </button>
          </div>
          {loadingPending ? (
            <Loading />
          ) : pending.length === 0 ? (
            <EmptyState text="Coda vuota. Nessuno spot da moderare." />
          ) : (
            pending.map(spot => (
              <div key={spot.id}>
                <PhotoCheckBadges checks={photoChecks[spot.id]} />
                <AdminCard spot={spot}
                  onApprove={handleApprove} onReject={handleReject}
                  onEdit={handleEdit} onDelete={handleDelete}
                  loading={loading === spot.id}
                />
              </div>
            ))
          )}
        </div>
      )}

      {/* ── TAB: TUTTI GLI SPOT ── */}
      {/* ── TAB: CONTESTI — i 39 spot rimasti a meta' dalla riforma ── */}
      {tab === 'contesti' && <AdminContesti />}

      {/* ── TAB: APPROVATI ── */}
      {tab === 'approvati' && <AdminApprovati />}

      {tab === 'all' && (
        <div style={{ padding: '16px 20px 0' }}>
          {loadingAll ? (
            <Loading />
          ) : (
            <>
              <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
                <select className="input-vhs" value={filterType} onChange={e => setFilterType(e.target.value as SpotType | 'all')} style={{ flex: 1, minWidth: 120 }}>
                  <option value="all">Tutti i tipi</option>
                  {Object.entries(TIPI_SPOT).map(([type, info]) => (
                    <option key={type} value={type}>{info.label}</option>
                  ))}
                </select>
                <select className="input-vhs" value={filterCity} onChange={e => setFilterCity(e.target.value)} style={{ flex: 1, minWidth: 120 }}>
                  <option value="">Tutte le città</option>
                  {uniqueCities.map(c => <option key={c} value={c}>{CITTA_ITALIANE.find(x => x.value === c)?.label ?? c}</option>)}
                </select>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--orange)', display: 'flex', alignItems: 'center' }}>
                  {displayAll.length} spot
                </div>
              </div>
              {displayAll.length === 0 ? (
                <EmptyState text="Nessuno spot trovato." />
              ) : (
                displayAll.map(spot => (
                  <AdminCard key={spot.id} spot={spot}
                    onApprove={handleApprove} onReject={handleReject}
                    onEdit={handleEdit} onDelete={handleDelete}
                    loading={loading === spot.id} showStatus
                  />
                ))
              )}
            </>
          )}
        </div>
      )}

      {/* ── TAB: COMMENTI ── */}
      {tab === 'comments' && (
        <div style={{ padding: '16px 20px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--gray-400)' }}>
              {adminComments.length} commenti
            </span>
            <button
              onClick={() => { setAdminComments([]); setLoadingComments(true); fetch('/api/admin/comments').then(r => r.json()).then(j => { if (j.ok) setAdminComments(j.data); else showMsg(j.error ?? LOAD_ERROR); }).catch(() => showMsg(LOAD_ERROR)).finally(() => setLoadingComments(false)); }}
              className="btn-ghost"
              style={{ fontSize: 12 }}
            >
              Aggiorna
            </button>
          </div>

          {loadingComments ? (
            <Loading />
          ) : adminComments.length === 0 ? (
            <EmptyState text="Nessun commento ancora." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {adminComments.map(c => (
                <div key={c.id} style={{
                  background: 'var(--gray-800)',
                  border: '1px solid var(--gray-700)',
                  borderRadius: 6,
                  padding: '12px 14px',
                  display: 'flex',
                  gap: 12,
                  alignItems: 'flex-start',
                }}>
                  {/* Content */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--orange)' }}>
                        @{c.username}
                      </span>
                      {c.spots && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)', background: 'var(--gray-700)', padding: '1px 6px', borderRadius: 2 }}>
                          {c.spots.name}{c.spots.city ? ` · ${c.spots.city}` : ''}
                        </span>
                      )}
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)', marginLeft: 'auto' }}>
                        {new Date(c.created_at).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p style={{ color: 'var(--bone)', fontSize: 14, lineHeight: 1.5, margin: 0, wordBreak: 'break-word' }}>
                      {c.text}
                    </p>
                  </div>
                  {/* Delete button */}
                  <button
                    onClick={() => handleDeleteComment(c)}
                    style={{
                      background: 'none', border: '1px solid var(--gray-600)',
                      borderRadius: 4, padding: '4px 10px',
                      color: '#e05555', fontFamily: 'var(--font-mono)', fontSize: 12,
                      cursor: 'pointer', flexShrink: 0,
                      transition: 'border-color 0.15s',
                    }}
                    onMouseEnter={e => (e.currentTarget.style.borderColor = '#e05555')}
                    onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--gray-600)')}
                  >
                    Elimina
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB: NUMERI ── */}
      {tab === 'numeri' && (
        <div style={{ padding: '16px 20px 40px', display: 'grid', gap: 18 }}>
          <AdminProductMetrics />
          {!numeri && <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)' }}>carico…</div>}

          {numeri && <>
            <Riquadro titolo="Freschezza degli spot" nota="Verde = confermato di recente. Cresce da solo verso l'arancione se nessuno conferma.">
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {Object.entries(numeri.spot.freschezza as Record<string, number>).map(([tono, n]) => (
                  <Numero key={tono} etichetta={tono} valore={n as number} />
                ))}
                <Numero etichetta="totale" valore={numeri.spot.totale} />
              </div>
              {numeri.spot.piuVecchi?.length > 0 && (
                <div style={{ marginTop: 12, fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', lineHeight: 1.8 }}>
                  Più vecchi: {numeri.spot.piuVecchi.map((s: any) => `${s.name} (${s.giorni}g)`).join(' · ')}
                </div>
              )}
            </Riquadro>

            <Riquadro titolo="Sfoglia" nota="Gli spot più scartati sono quelli con la foto sbagliata.">
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                <Numero etichetta="mi piace" valore={numeri.swipe.like} />
                <Numero etichetta="passo" valore={numeri.swipe.pass} />
                <Numero etichetta="ultimi 7 giorni" valore={numeri.swipe.ultimaSettimana} />
              </div>
              {numeri.swipe.piuScartati?.length > 0 && (
                <div style={{ marginTop: 12, fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', lineHeight: 1.8 }}>
                  {numeri.swipe.piuScartati.map((s: any) => (
                    <div key={s.slug}>{s.name} — scartato dal {s.percentualeScarto}% ({s.pass} no, {s.like} sì)</div>
                  ))}
                </div>
              )}
            </Riquadro>

            <Riquadro titolo="Registrazione — storico degli ultimi 30 giorni" nota="Raccolta disattivata. Questi dati precedono i nuovi contatori aggregati.">
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                <Numero etichetta="tentativi" valore={numeri.registrazione.tentativi} />
                <Numero etichetta="completati" valore={numeri.registrazione.riusciti} />
                <Numero etichetta="tempo mediano" valore={numeri.registrazione.tempoMedianoSecondi ?? '—'} suffisso="s" />
              </div>
              {numeri.registrazione.abbandoniPerCampo?.length > 0 && (
                <div style={{ marginTop: 12, fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', lineHeight: 1.8 }}>
                  Abbandoni: {numeri.registrazione.abbandoniPerCampo.map(([campo, n]: [string, number]) => `${campo} (${n})`).join(' · ')}
                </div>
              )}
              {numeri.registrazione.erroriPiuFrequenti?.length > 0 && (
                <div style={{ marginTop: 6, fontFamily: 'var(--font-mono)', fontSize: 12, color: '#ff8080', lineHeight: 1.8 }}>
                  Errori: {numeri.registrazione.erroriPiuFrequenti.map(([m, n]: [string, number]) => `${m} (${n})`).join(' · ')}
                </div>
              )}
            </Riquadro>

            <Riquadro titolo="Rider per regione" nota="È il numero che si mette in un media kit.">
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-300)', lineHeight: 1.9 }}>
                {numeri.rider.conDettagli === 0
                  ? 'Ancora nessuno ha compilato il profilo: la registrazione nuova è di oggi.'
                  : numeri.rider.perRegione.map(([r, n]: [string, number]) => `${r}: ${n}`).join(' · ')}
              </div>
            </Riquadro>
          </>}
        </div>
      )}

      {/* ── TAB: UTENTI ── */}
      {tab === 'users' && (
        <div style={{ padding: '16px 20px 0' }}>

          {/* Esportazione dati rider.
              Due file distinti di proposito: l'aggregato non contiene nessuna
              persona e si può mandare a uno sponsor; l'anagrafica sì, e ogni
              copia che esce è una responsabilità in più. Il primo è in
              evidenza, il secondo è defilato. */}
          <div style={{
            border: '1px solid var(--gray-700)', borderRadius: 8,
            padding: '14px', marginBottom: 16, background: 'rgba(255,255,255,0.02)',
          }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--bone)', marginBottom: 4 }}>
              Esporta dati rider
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)', lineHeight: 1.6, marginBottom: 12 }}>
              L&apos;aggregato è il file da media kit: conteggi per regione, disciplina e fascia d&apos;età, nessun dato personale.
            </div>
            <a
              href="/api/admin/export/riders?tipo=aggregato"
              style={{
                display: 'inline-block', padding: '9px 14px',
                background: 'var(--orange)', color: '#000', borderRadius: 6,
                fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 600,
                textDecoration: 'none', 
              }}
            >
              Scarica aggregato
            </a>
            <div style={{ marginTop: 10 }}>
              <a
                href="/api/admin/export/riders?tipo=completo"
                onClick={e => {
                  if (!window.confirm(
                    'Stai per scaricare l\'anagrafica completa: email e date di nascita, minorenni compresi.\n\n' +
                    'Scaricala solo se ti serve davvero, e cancellala quando hai finito. ' +
                    'Per gli sponsor basta il file aggregato.\n\nProcedo?'
                  )) e.preventDefault();
                }}
                style={{
                  fontFamily: 'var(--font-mono)', fontSize: 12,
                  color: 'var(--gray-500)', textDecoration: 'underline',
                  textUnderlineOffset: 3,
                }}
              >
                scarica anagrafica completa
              </a>
            </div>
          </div>

          {/* Search + refresh bar */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, alignItems: 'center' }}>
            <input
              value={userSearch}
              onChange={e => setUserSearch(e.target.value)}
              placeholder="Cerca @username..."
              className="input-vhs"
              style={{ flex: 1 }}
            />
            <button
              onClick={() => { setAdminUsers([]); setLoadingUsers(true); fetch('/api/admin/users').then(r => r.json()).then(j => { if (j.ok) setAdminUsers(j.data); else showMsg(j.error ?? LOAD_ERROR); }).catch(() => showMsg(LOAD_ERROR)).finally(() => setLoadingUsers(false)); }}
              className="btn-ghost"
              style={{ fontSize: 12, flexShrink: 0 }}
            >
              Aggiorna
            </button>
          </div>

          {loadingUsers ? <Loading /> : (() => {
            const q = userSearch.toLowerCase().replace('@', '');
            const filtered = q ? adminUsers.filter(u => u.username.toLowerCase().includes(q)) : adminUsers;
            return filtered.length === 0 ? (
              <EmptyState text="Nessun utente trovato." />
            ) : (
              <>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)', marginBottom: 10 }}>
                  {filtered.length} utenti registrati
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {filtered.map(u => (
                    <div key={u.id} style={{
                      background: 'var(--gray-800)',
                      border: '1px solid var(--gray-700)',
                      borderRadius: 8,
                      padding: '14px 16px',
                    }}>
                      {/* User header */}
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
                        {/* Avatar */}
                        <div style={{
                          width: 40, height: 40, borderRadius: '50%',
                          background: 'var(--orange)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontFamily: 'var(--font-mono)', fontSize: 16, color: '#000',
                          fontWeight: 600, flexShrink: 0,
                        }}>
                          {u.username[0].toUpperCase()}
                        </div>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 15, color: 'var(--orange)' }}>
                              @{u.username}
                            </span>
                            {u.instagram_handle && (
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)' }}>
                                IG: @{u.instagram_handle}
                              </span>
                            )}
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)', marginLeft: 'auto' }}>
                              {new Date(u.created_at).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </span>
                          </div>

                          {/* Stats row */}
                          <div style={{ display: 'flex', gap: 12, marginTop: 4, flexWrap: 'wrap' }}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: u.spot_count > 0 ? 'var(--bone)' : 'var(--gray-600)' }}>
                              {u.spot_count} spot
                            </span>
                            {u.pending_spots > 0 && (
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: '#ffce4d' }}>
                                {u.pending_spots} in attesa
                              </span>
                            )}
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: u.comment_count > 0 ? 'var(--bone)' : 'var(--gray-600)' }}>
                              {u.comment_count} commenti
                            </span>
                          </div>

                          {/* Bio */}
                          {u.bio && (
                            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', margin: '6px 0 0', lineHeight: 1.4, wordBreak: 'break-word' }}>
                              {u.bio.length > 120 ? u.bio.slice(0, 120) + '…' : u.bio}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <a
                          href={`/u/${u.username}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontFamily: 'var(--font-mono)', fontSize: 12,
                            background: 'transparent', border: '1px solid var(--gray-600)',
                            borderRadius: 4, color: 'var(--bone)',
                            padding: '6px 12px', cursor: 'pointer', textDecoration: 'none',
                            display: 'inline-flex', alignItems: 'center',
                          }}
                        >
                          Vedi profilo
                        </a>
                        {u.comment_count > 0 && (
                          <button
                            onClick={() => handleDeleteUserComments(u.username)}
                            style={{
                              fontFamily: 'var(--font-mono)', fontSize: 12,
                              background: 'transparent', border: '1px solid rgba(255,100,100,0.4)',
                              borderRadius: 4, color: '#e05555',
                              padding: '6px 12px', cursor: 'pointer',
                            }}
                          >
                            Elimina commenti ({u.comment_count})
                          </button>
                        )}
                        <button
                          onClick={() => handleSuspendUser(u.username)}
                          style={{
                            fontFamily: 'var(--font-mono)', fontSize: 12,
                            background: 'rgba(255,50,50,0.08)', border: '1px solid rgba(255,50,50,0.5)',
                            borderRadius: 4, color: '#ff4444',
                            padding: '6px 12px', cursor: 'pointer',
                          }}
                        >
                          Sospendi
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* ── TAB: EVENTI ── */}
      {tab === 'events' && (
        <div style={{ padding: '16px 20px 0' }}>
          {/* Form editor */}
          {editingEvent ? (
            <EventForm
              event={editingEvent}
              onChange={setEditingEvent}
              onSave={saveEvent}
              onCancel={() => setEditingEvent(null)}
              saving={savingEvent}
            />
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--gray-400)' }}>
                  {events.length} eventi
                </span>
                <button
                  onClick={() => setEditingEvent({ ...EMPTY_EVENT })}
                  style={{ fontFamily: 'var(--font-mono)', fontSize: 13, background: 'var(--orange)', color: '#000', border: 'none', borderRadius: 4, padding: '8px 16px', cursor: 'pointer' }}
                >
                  + Nuovo evento
                </button>
              </div>

              {loadingEvents ? <Loading /> : events.length === 0 ? (
                <EmptyState text="Nessun evento. Creane uno." />
              ) : (
                events.map(e => (
                  <EventRow
                    key={e.id} event={e}
                    onEdit={() => setEditingEvent({ ...e })}
                    onDelete={() => deleteEvent(e.id, e.title)}
                    onDecide={action => decideEvent(e.id, action)}
                  />
                ))
              )}
            </>
          )}
        </div>
      )}

      {/* ── TAB: NEWS ── */}
      {tab === 'news' && (
        <div style={{ padding: '16px 20px 0' }}>
          {editingNews ? (
            <NewsForm
              article={editingNews}
              onChange={setEditingNews}
              onSave={saveNews}
              onCancel={() => setEditingNews(null)}
              saving={savingNews}
            />
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--gray-400)' }}>
                  {newsList.length} articoli
                </span>
                <button
                  onClick={() => setEditingNews({ ...EMPTY_NEWS })}
                  style={{ fontFamily: 'var(--font-mono)', fontSize: 13, background: 'var(--orange)', color: '#000', border: 'none', borderRadius: 4, padding: '8px 16px', cursor: 'pointer' }}
                >
                  + Nuovo articolo
                </button>
              </div>

              {loadingNews ? <Loading /> : newsList.length === 0 ? (
                <EmptyState text="Nessun articolo. Creane uno." />
              ) : (
                newsList.map(n => (
                  <NewsRow
                    key={n.id} article={n}
                    onEdit={() => {
                      const photosText = n.news_photos?.length
                        ? n.news_photos
                            .sort((a, b) => a.position - b.position)
                            .map(p => p.caption ? `${p.url} | ${p.caption}` : p.url)
                            .join('\n')
                        : '';
                      setEditingNews({ ...n, extra_photos_text: photosText });
                    }}
                    onDelete={() => deleteNews(n.id, n.title)}
                  />
                ))
              )}
            </>
          )}
        </div>
      )}

      {/* ── TAB: FOTO PENDENTI ── */}
      {tab === 'photos' && (
        <div style={{ padding: '16px 20px 0' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--gray-400)', marginBottom: 16 }}>
            {loadingPhotos ? 'Caricamento...' : `${pendingPhotos.length} foto in attesa di approvazione`}
          </div>
          {pendingPhotos.length === 0 && !loadingPhotos && (
            <div style={{ textAlign: 'center', padding: '40px 0', fontFamily: 'var(--font-mono)', color: 'var(--gray-500)' }}>
              Nessuna foto in attesa
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
            {pendingPhotos.map(photo => (
              <div key={photo.id} style={{
                background: 'var(--gray-800)', border: '1px solid var(--gray-700)',
                borderRadius: 8, overflow: 'hidden',
              }}>
                <img src={photo.url} alt="" style={{ width: '100%', height: 200, objectFit: 'cover', display: 'block' }} loading="lazy" />
                <div style={{ padding: '10px 12px' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--bone)', marginBottom: 4 }}>
                    {(photo.spots as any)?.name ?? 'Spot sconosciuto'}
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)', marginBottom: 8 }}>
                    {(photo.spots as any)?.city ?? ''} · {new Date(photo.created_at).toLocaleDateString('it-IT')}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      onClick={() => handlePhotoAction(photo.id, 'approve')}
                      style={{
                        flex: 1, padding: '8px', border: 'none', borderRadius: 4,
                        background: '#00c851', color: '#000', fontFamily: 'var(--font-mono)',
                        fontSize: 12, fontWeight: 600, cursor: 'pointer',
                      }}
                    >
                      Approva
                    </button>
                    <button
                      onClick={() => handlePhotoAction(photo.id, 'reject')}
                      style={{
                        flex: 1, padding: '8px', border: '1px solid var(--gray-600)', borderRadius: 4,
                        background: 'transparent', color: '#ff4444', fontFamily: 'var(--font-mono)',
                        fontSize: 12, cursor: 'pointer',
                      }}
                    >
                      Rifiuta
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB: IMPORTA ── */}
      {tab === 'import' && (
        <div style={{ padding: '16px 20px 0' }}>
          <AdminImportKML onImportDone={(n) => { showMsg(`Importati ${n} spot!`); setTab('all'); setAllSpots([]); }} />
        </div>
      )}

      {/* ── TAB: STATS ── */}
      {tab === 'stats' && (
        <div style={{ padding: '20px' }}>
          {allSpots.length === 0 && !loadingAll && (
            <div style={{ textAlign: 'center', paddingTop: 20 }}>
              <button onClick={() => { setLoadingAll(true); fetch('/api/admin/all-spots').then(r => r.json()).then(j => { if (j.ok) setAllSpots(j.data); else showMsg(j.error ?? LOAD_ERROR); }).catch(() => showMsg(LOAD_ERROR)).finally(() => setLoadingAll(false)); }}
                className="btn-secondary" style={{ margin: '0 auto' }}>Carica statistiche</button>
            </div>
          )}
          {total > 0 && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 24 }}>
                <StatCard label="Spot online"       value={String(total)}                                    color="var(--orange)" />
                <StatCard label="In attesa"          value={String(pending.length)}                           color="#ffce4d" />
                <StatCard label="Alive"              value={String(byCondition.alive)}                        color="#00c851" />
                <StatCard label="Bustati/Demoliti"   value={String(byCondition.bustato + byCondition.demolito)} color="#888" />
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', marginBottom: 10 }}>Per tipo</div>
              {byType.map(({ type, info, count }) => (
                <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ width: 28 }}><MapIcon name={type} size={18} /></span>
                  <div style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--bone)' }}>{info.label}</div>
                  <div style={{ width: `${total > 0 ? (count / total) * 140 : 0}px`, height: 8, background: info.color, borderRadius: 2 }} />
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--orange)', width: 30, textAlign: 'right' }}>{count}</span>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════
   EVENT FORM
═══════════════════════════════════ */
function EventForm({
  event, onChange, onSave, onCancel, saving,
}: {
  event: Partial<AdminEvent>;
  onChange: (e: Partial<AdminEvent>) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const set = (k: keyof AdminEvent, v: string) => onChange({ ...event, [k]: v });

  /* ── Spot search state ── */
  const [spotQ,      setSpotQ]      = useState('');
  const [spotRes,    setSpotRes]    = useState<SpotOption[]>([]);
  const [spotBusy,   setSpotBusy]   = useState(false);
  const [spotOpen,   setSpotOpen]   = useState(false);

  useEffect(() => {
    if (spotQ.length < 2) { setSpotRes([]); setSpotOpen(false); return; }
    const t = setTimeout(async () => {
      setSpotBusy(true);
      try {
        const r = await fetch('/api/admin/all-spots').then(x => x.json());
        if (r.ok) {
          const q = spotQ.toLowerCase();
          const filtered = (r.data as Array<{ id: string; name: string; slug: string; city?: string; status: string }>)
            .filter(s => s.status === 'approved' && (
              s.name.toLowerCase().includes(q) ||
              (s.city ?? '').toLowerCase().includes(q)
            ))
            .slice(0, 8)
            .map(s => ({ id: s.id, name: s.name, slug: s.slug, city: s.city }));
          setSpotRes(filtered);
          setSpotOpen(filtered.length > 0);
        }
      } catch { /* noop */ }
      setSpotBusy(false);
    }, 350);
    return () => clearTimeout(t);
  }, [spotQ]);

  const selectSpot = (s: SpotOption) => {
    onChange({ ...event, spot_id: s.id, spot: { name: s.name, slug: s.slug } });
    setSpotQ('');
    setSpotRes([]);
    setSpotOpen(false);
  };

  const clearSpot = () => onChange({ ...event, spot_id: null, spot: null });

  return (
    <div style={{ background: 'var(--gray-800)', border: '1px solid var(--gray-700)', borderRadius: 8, padding: 20 }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 16, color: 'var(--orange)', marginBottom: 20 }}>
        {event.id ? 'Modifica evento' : '+ Nuovo evento'}
      </div>

      <div style={{ display: 'grid', gap: 14 }}>
        <div>
          <label style={labelStyle}>Titolo *</label>
          <input style={inputStyle} value={event.title ?? ''} onChange={e => set('title', e.target.value)} placeholder="Titolo evento" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <label style={labelStyle}>Data e ora *</label>
            <input type="datetime-local" style={inputStyle} value={event.event_date ? event.event_date.slice(0,16) : ''} onChange={e => set('event_date', e.target.value + ':00')} />
          </div>
          <div>
            <label style={labelStyle}>Stato</label>
            <select style={inputStyle} value={event.status ?? 'published'} onChange={e => set('status', e.target.value)}>
              <option value="published">Pubblicato</option>
              <option value="draft">Bozza</option>
            </select>
          </div>
        </div>

        {/* ── Spot collegato ── */}
        <div>
          <label style={labelStyle}>Spot collegato (opzionale)</label>
          {event.spot_id ? (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 12px',
              background: 'rgba(255,106,0,0.08)',
              border: '1px solid rgba(255,106,0,0.35)',
              borderRadius: 4,
            }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--orange)', flex: 1 }}>
                {event.spot?.name ?? event.spot_id}
              </span>
              <button
                onClick={clearSpot}
                style={{ background: 'transparent', border: 'none', color: 'var(--gray-400)', cursor: 'pointer', fontSize: 16, padding: 0, lineHeight: 1 }}
              ><MapIcon name="close" size={20} /></button>
            </div>
          ) : (
            <div style={{ position: 'relative' }}>
              <input
                style={inputStyle}
                value={spotQ}
                onChange={e => setSpotQ(e.target.value)}
                onBlur={() => setTimeout(() => setSpotOpen(false), 180)}
                placeholder="Cerca uno spot nel database..."
              />
              {spotBusy && (
                <span style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)',
                }}>
                  ...
                </span>
              )}
              {spotOpen && spotRes.length > 0 && (
                <div style={{
                  position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 30,
                  background: 'var(--gray-800)',
                  border: '1px solid var(--gray-600)',
                  borderRadius: '0 0 6px 6px',
                  maxHeight: 220, overflowY: 'auto',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                }}>
                  {spotRes.map(s => (
                    <div
                      key={s.id}
                      onMouseDown={() => selectSpot(s)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '9px 12px', cursor: 'pointer',
                        borderBottom: '1px solid rgba(255,255,255,0.04)',
                      }}
                      onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,106,0,0.08)')}
                      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                    >
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--bone)', flex: 1 }}>
                        {s.name}
                      </span>
                      {s.city && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)' }}>
                          {s.city}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', marginTop: 4 }}>
            Collega un park/spot del database → comparirà come link diretto nella pagina eventi
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <label style={labelStyle}>Location / Venue</label>
            <input style={inputStyle} value={event.location ?? ''} onChange={e => set('location', e.target.value)} placeholder="Nome del posto" />
          </div>
          <div>
            <label style={labelStyle}>Città</label>
            <input style={inputStyle} value={event.city ?? ''} onChange={e => set('city', e.target.value)} placeholder="es. Verona" />
          </div>
        </div>

        <div>
          <label style={labelStyle}>Descrizione</label>
          <textarea style={{ ...inputStyle, resize: 'vertical', minHeight: 80 }} value={event.description ?? ''} onChange={e => set('description', e.target.value)} placeholder="Descrivi l'evento..." />
        </div>

        <div>
          <label style={labelStyle}>Cover / locandina</label>
          <ImageUploader value={event.cover_url ?? ''} onChange={url => onChange({ ...event, cover_url: url })} />
        </div>

        <div>
          <label style={labelStyle}>Link info / iscrizioni</label>
          <input style={inputStyle} value={event.link_url ?? ''} onChange={e => set('link_url', e.target.value)} placeholder="https://..." />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
        <button
          onClick={onSave} disabled={saving}
          style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: 14, background: 'var(--orange)', color: '#000', border: 'none', borderRadius: 4, padding: '10px', cursor: 'pointer', opacity: saving ? 0.6 : 1 }}
        >
          {saving ? 'Salvataggio...' : event.id ? 'Salva modifiche' : 'Crea evento'}
        </button>
        <button
          onClick={onCancel}
          style={{ fontFamily: 'var(--font-mono)', fontSize: 14, background: 'transparent', color: 'var(--gray-400)', border: '1px solid var(--gray-700)', borderRadius: 4, padding: '10px 18px', cursor: 'pointer' }}
        >
          Annulla
        </button>
      </div>
    </div>
  );
}

function EventRow({ event: e, onEdit, onDelete, onDecide }: { event: AdminEvent; onEdit: () => void; onDelete: () => void; onDecide: (action: 'approve' | 'reject') => void }) {
  const date = e.event_date ? formatEventRange(e) : '';
  const isPast = !!e.event_date && isEventPast(e, todayInRome());
  const isPending = e.moderation_status === 'pending';
  const isFound = isPending && !!e.source_aggregator;
  return (
    <div style={{
      background: isPending ? 'rgba(255,170,0,0.06)' : 'var(--gray-800)',
      border: isPending ? '1px solid rgba(255,170,0,0.45)' : '1px solid var(--gray-700)',
      borderRadius: 8, padding: '14px 16px', marginBottom: 10, display: 'flex', flexWrap: isFound ? 'wrap' : undefined, alignItems: 'center', gap: 12,
    }}>
      <div style={{ flex: isFound ? '1 1 240px' : 1, minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 15, color: 'var(--bone)', marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {e.title}
        </div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {date && <span>{date}</span>}
          {e.city && <span>{e.city}</span>}
          <span style={{ color: isPast ? 'var(--gray-400)' : '#00c851' }}>{isPast ? 'Passato' : 'In arrivo'}</span>
          <span style={{ color: e.status === 'published' ? 'var(--orange)' : 'var(--gray-400)' }}>{e.status === 'published' ? 'Pubblicato' : 'Bozza'}</span>
          {isPending && (
            <span style={{
              background: '#ffaa00', color: '#000', padding: '2px 8px', borderRadius: 999,
              fontWeight: 600, fontSize: 12, 
            }}>
              Da moderare{e.submitted_by_username ? ` · @${e.submitted_by_username}` : ''}
            </span>
          )}
          {isFound && e.source_url && <a href={e.source_url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--orange)' }}>Fonte</a>}
        </div>
      </div>
      {isFound && <button onClick={() => onDecide('approve')} style={{ fontFamily: 'var(--font-mono)', fontSize: 12, background: '#00c851', border: '1px solid #00c851', borderRadius: 4, color: '#000', padding: '6px 12px', cursor: 'pointer' }}>Pubblica</button>}
      <button onClick={onEdit} style={{ fontFamily: 'var(--font-mono)', fontSize: 12, background: 'transparent', border: '1px solid var(--gray-600)', borderRadius: 4, color: 'var(--bone)', padding: '6px 12px', cursor: 'pointer' }}>Modifica</button>
      <button onClick={isFound ? () => onDecide('reject') : onDelete} style={{ fontFamily: 'var(--font-mono)', fontSize: 12, background: 'transparent', border: '1px solid rgba(255,50,50,0.4)', borderRadius: 4, color: '#ff4444', padding: '6px 12px', cursor: 'pointer' }}>{isFound ? 'Scarta' : 'Elimina'}</button>
    </div>
  );
}

/* ═══════════════════════════════════
   NEWS FORM
═══════════════════════════════════ */
function NewsForm({
  article, onChange, onSave, onCancel, saving,
}: {
  article: Partial<AdminNews>;
  onChange: (n: Partial<AdminNews>) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const set = (k: keyof AdminNews, v: string) => onChange({ ...article, [k]: v });

  return (
    <div style={{ background: 'var(--gray-800)', border: '1px solid var(--gray-700)', borderRadius: 8, padding: 20 }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 16, color: 'var(--orange)', marginBottom: 20 }}>
        {article.id ? 'Modifica articolo' : '+ Nuovo articolo'}
      </div>

      <div style={{ display: 'grid', gap: 14 }}>
        <div>
          <label style={labelStyle}>Titolo *</label>
          <input style={inputStyle} value={article.title ?? ''} onChange={e => set('title', e.target.value)} placeholder="Titolo dell'articolo" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <label style={labelStyle}>Stato</label>
            <select style={inputStyle} value={article.status ?? 'draft'} onChange={e => set('status', e.target.value)}>
              <option value="draft">Bozza</option>
              <option value="published">Pubblicato</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>Tag (virgola separati)</label>
            <input style={inputStyle} value={article.tags ?? ''} onChange={e => set('tags', e.target.value)} placeholder="bmx, spot, verona" />
          </div>
        </div>

        <div>
          <label style={labelStyle}>Excerpt (anteprima)</label>
          <textarea style={{ ...inputStyle, resize: 'vertical', minHeight: 60 }} value={article.excerpt ?? ''} onChange={e => set('excerpt', e.target.value)} placeholder="Breve descrizione per i preview..." />
        </div>

        <div>
          <label style={labelStyle}>Immagine copertina</label>
          <ImageUploader value={article.cover_url ?? ''} onChange={url => onChange({ ...article, cover_url: url })} />
        </div>

        <div>
          <label style={labelStyle}>Corpo articolo (supporta **grassetto**, *corsivo*, # Titolo, ## Sottotitolo, - liste, link YouTube)</label>
          <textarea
            style={{ ...inputStyle, resize: 'vertical', minHeight: 240, lineHeight: 1.6 }}
            value={article.body ?? ''}
            onChange={e => set('body', e.target.value)}
            placeholder={`# Titolo sezione\n\nTesto del paragrafo qui...\n\nhttps://youtube.com/watch?v=...\n\n## Sottotitolo\n\n**Parola in grassetto** e *corsivo*.\n\n- Elemento lista\n- Elemento lista`}
          />
        </div>

        <div>
          <label style={labelStyle}>Foto extra (un URL per riga, opzionale: url | caption)</label>
          <textarea
            style={{ ...inputStyle, resize: 'vertical', minHeight: 80, lineHeight: 1.6 }}
            value={article.extra_photos_text ?? ''}
            onChange={e => onChange({ ...article, extra_photos_text: e.target.value })}
            placeholder={`https://example.com/foto1.jpg\nhttps://example.com/foto2.jpg | Didascalia foto`}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
        <button
          onClick={onSave} disabled={saving}
          style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: 14, background: 'var(--orange)', color: '#000', border: 'none', borderRadius: 4, padding: '10px', cursor: 'pointer', opacity: saving ? 0.6 : 1 }}
        >
          {saving ? 'Salvataggio...' : article.id ? 'Salva modifiche' : 'Pubblica articolo'}
        </button>
        <button
          onClick={onCancel}
          style={{ fontFamily: 'var(--font-mono)', fontSize: 14, background: 'transparent', color: 'var(--gray-400)', border: '1px solid var(--gray-700)', borderRadius: 4, padding: '10px 18px', cursor: 'pointer' }}
        >
          Annulla
        </button>
      </div>
    </div>
  );
}

function NewsRow({ article: n, onEdit, onDelete }: { article: AdminNews; onEdit: () => void; onDelete: () => void }) {
  const date = n.published_at
    ? new Date(n.published_at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })
    : new Date(n.created_at).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  const tags = n.tags ? n.tags.split(',').map(t => t.trim()).filter(Boolean) : [];
  return (
    <div style={{ background: 'var(--gray-800)', border: '1px solid var(--gray-700)', borderRadius: 8, padding: '14px 16px', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 12 }}>
      {n.cover_url && (
        <img src={n.cover_url} alt={n.title} style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} />
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 15, color: 'var(--bone)', marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {n.title}
        </div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span>{date}</span>
          <span style={{ color: n.status === 'published' ? '#00c851' : 'var(--gray-400)' }}>{n.status === 'published' ? 'Pubblicato' : 'Bozza'}</span>
          {n.post_type === 'request' && <span style={{ color: '#38bdf8' }}>REQ</span>}
          {n.request_resolved && <span style={{ color: '#00c851' }}>Risolta</span>}
          {tags.slice(0, 2).map(t => <span key={t} style={{ color: 'var(--orange)' }}>#{t}</span>)}
        </div>
      </div>
      <button onClick={onEdit} style={{ fontFamily: 'var(--font-mono)', fontSize: 12, background: 'transparent', border: '1px solid var(--gray-600)', borderRadius: 4, color: 'var(--bone)', padding: '6px 12px', cursor: 'pointer' }}>Modifica</button>
      <button onClick={onDelete} style={{ fontFamily: 'var(--font-mono)', fontSize: 12, background: 'transparent', border: '1px solid rgba(255,50,50,0.4)', borderRadius: 4, color: '#ff4444', padding: '6px 12px', cursor: 'pointer' }}>Elimina</button>
    </div>
  );
}

/* ═══════════════════════════════════
   SHARED UTILS
═══════════════════════════════════ */
function Loading() {
  return (
    <div style={{ textAlign: 'center', paddingTop: 40, fontFamily: 'var(--font-mono)', color: 'var(--orange)', fontSize: 16 }}>
      CARICAMENTO...
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div style={{ textAlign: 'center', paddingTop: 60 }}>
      <p style={{ fontFamily: 'var(--font-mono)', color: 'var(--bone)', fontSize: 16, lineHeight: 1.5 }}>{text}</p>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ background: 'var(--gray-800)', border: `1px solid ${color}22`, borderRadius: 6, padding: '16px 18px' }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 32, color, lineHeight: 1 }}>{value}</div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', marginTop: 4, }}>{label}</div>
    </div>
  );
}

/* ═══════════════════════════════════
   IMAGE UPLOADER
   Upload foto o incolla URL manuale.
═══════════════════════════════════ */
function ImageUploader({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr]             = useState<string | null>(null);
  const inputRef                  = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setUploading(true);
    setErr(null);
    try {
      const compressed = await compressImage(file);
      const fd = new FormData();
      fd.append('file', compressed);
      const res  = await fetch('/api/admin/upload-cover', { method: 'POST', body: fd });
      const json = await res.json();
      if (json.ok) {
        onChange(json.url);
      } else {
        setErr(json.error ?? 'Errore upload');
      }
    } catch {
      setErr('Errore di rete');
    }
    setUploading(false);
  };

  return (
    <div>
      {/* Preview cover se presente */}
      {value && (
        <div style={{ position: 'relative', marginBottom: 10, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--gray-700)' }}>
          <img
            src={value} alt="Cover"
            style={{ width: '100%', maxHeight: 220, objectFit: 'cover', display: 'block' }}
          />
          <button
            onClick={() => onChange('')}
            style={{
              position: 'absolute', top: 8, right: 8,
              background: 'rgba(0,0,0,0.7)', border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: 6, color: '#fff',
              fontFamily: 'var(--font-mono)', fontSize: 12,
              padding: '4px 10px', cursor: 'pointer',
            }}
          >
            Rimuovi
          </button>
        </div>
      )}

      {/* Input URL + bottone upload */}
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          style={{ ...inputStyle, flex: 1 }}
          value={value}
          onChange={e => { setErr(null); onChange(e.target.value); }}
          placeholder="https://... oppure carica dal dispositivo →"
        />
        <button
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          style={{
            fontFamily: 'var(--font-mono)', fontSize: 13,
            background: uploading ? 'var(--gray-700)' : 'rgba(255,106,0,0.15)',
            border: '1px solid rgba(255,106,0,0.5)',
            borderRadius: 4, color: 'var(--orange)',
            padding: '8px 14px', cursor: uploading ? 'default' : 'pointer',
            whiteSpace: 'nowrap', flexShrink: 0,
            opacity: uploading ? 0.6 : 1,
          }}
        >
          {uploading ? 'Upload...' : 'Carica foto'}
        </button>
      </div>

      {/* File input nascosto */}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        style={{ display: 'none' }}
        onChange={e => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          e.target.value = '';
        }}
      />

      {err && (
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: '#ff5555', marginTop: 5 }}>
          {err}
        </div>
      )}
    </div>
  );
}

/* ── Riquadri della scheda Numeri ── */
function Riquadro({ titolo, nota, children }: { titolo: string; nota?: string; children: React.ReactNode }) {
  return (
    <div style={{ border: '1px solid var(--gray-700)', borderRadius: 8, padding: '14px', background: 'rgba(255,255,255,0.02)' }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--orange)', marginBottom: 2 }}>{titolo}</div>
      {nota && <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)', marginBottom: 12, lineHeight: 1.5 }}>{nota}</div>}
      {children}
    </div>
  );
}

function Numero({ etichetta, valore, suffisso }: { etichetta: string; valore: number | string; suffisso?: string }) {
  return (
    <div style={{ minWidth: 74 }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 24, color: 'var(--bone)', fontVariantNumeric: 'tabular-nums' }}>
        {valore}{suffisso ?? ''}
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)', }}>
        {etichetta}
      </div>
    </div>
  );
}
