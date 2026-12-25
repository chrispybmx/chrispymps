'use client';

import { useEffect, useState } from 'react';
import MapIcon from './MapIcon';
import type { NearbyEvent } from '@/app/api/events/nearby/route';

interface Props {
  /** Posizione dell'utente; senza questa non sappiamo cosa gli è vicino. */
  userPos: { lat: number; lon: number } | null;
}

/**
 * Striscia "c'è un jam vicino" sulla mappa.
 *
 * Sostituisce JamBanner, che era cablato su un singolo evento (Colle del Cemento
 * V4, 6 giugno 2026) e si auto-nascondeva a evento passato: da metà giugno era
 * uno slot morto. Nel frattempo il calendario conteneva un jam a Mestre a dieci
 * giorni di distanza, raggiungibile solo passando dal menu laterale.
 *
 * Regola: si mostra solo se c'è un evento davvero vicino e davvero imminente.
 * Un banner che compare sempre smette di essere un segnale.
 */
export default function NearbyEventBanner({ userPos }: Props) {
  const [event, setEvent]         = useState<NearbyEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [brokenCover, setBrokenCover] = useState(false);

  useEffect(() => {
    if (!userPos) return;
    let cancelled = false;

    fetch(`/api/events/nearby?lat=${userPos.lat}&lon=${userPos.lon}`)
      .then(r => r.json())
      .then((j: { ok: boolean; data?: NearbyEvent[] }) => {
        if (cancelled || !j.ok || !j.data?.length) return;
        const next = j.data[0];
        try {
          if (sessionStorage.getItem(`cmaps_event_banner_off_${next.id}`)) return;
        } catch { /* sessionStorage non disponibile → mostriamo comunque */ }
        setEvent(next);
      })
      .catch(() => { /* nessun banner, nessun rumore */ });

    return () => { cancelled = true; };
  }, [userPos]);

  if (!event || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try { sessionStorage.setItem(`cmaps_event_banner_off_${event.id}`, '1'); } catch {}
  };

  const when =
    event.ongoing ? 'in corso'
    : event.daysAway === 0 ? 'oggi'
    : event.daysAway === 1 ? 'domani'
    : `tra ${event.daysAway} giorni`;

  const distance = event.km < 1
    ? 'qui vicino'
    : `${event.km < 10 ? event.km.toFixed(1).replace('.', ',') : Math.round(event.km)} km da te`;

  return (
    <div className="cm-event-banner">
      <a href={event.link_url || '/events'} {...(event.link_url ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        <span className="cm-event-banner-cover">
          {event.cover_url && !brokenCover
            ? <img src={event.cover_url} alt="" onError={() => setBrokenCover(true)} />
            : <MapIcon name="calendar" size={22} />}
        </span>
        <span className="cm-event-banner-text">
          <strong>{event.title}</strong>
          <span>{[when, event.city, distance].filter(Boolean).join(' · ')}</span>
        </span>
      </a>
      <button type="button" className="btn-ghost" onClick={dismiss} aria-label="Nascondi evento"><MapIcon name="close" size={18} /></button>
    </div>
  );
}
