'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import type { CalendarEvent } from './EventsCalendar';
import { escapeHtml } from '@/lib/escape-html';
import { formatEventRange } from '@/lib/event-dates';
import { EVENT_DISCIPLINES, EVENT_LEVELS } from '@/lib/events';
import styles from './events.module.css';
import { CARTO_CREDIT } from '@/lib/map-tiles';

let L: typeof import('leaflet') | null = null;

function pinSvg(discipline: string): string {
  const color = EVENT_DISCIPLINES[discipline]?.color ?? '#999';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 30 38">
    <path d="M15 0C6.72 0 0 6.72 0 15c0 8.28 15 23 15 23S30 23.28 30 15C30 6.72 23.28 0 15 0z"
          fill="${color}" stroke="#0a0a0a" stroke-width="1.5"/>
    <circle cx="15" cy="15" r="5" fill="#0a0a0a"/>
  </svg>`;
}

export default function EventsMap({ events }: { events: CalendarEvent[] }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<import('leaflet').Map | null>(null);
  const markersRef = useRef<import('leaflet').Marker[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!L) {
        L = (await import('leaflet')).default;
        // Fix Leaflet default icon paths in Next.js
        delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
      }
      if (cancelled || !mapRef.current) return;

      // Init map se non già creato
      if (!mapInstanceRef.current) {
        mapInstanceRef.current = L.map(mapRef.current, {
          center: [45, 10],
          zoom: 4,
          zoomControl: true,
          attributionControl: true,
        });

        // Dark tile layer (CartoDB Dark Matter)
        L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
          attribution: CARTO_CREDIT,
          maxZoom: 19,
          subdomains: 'abcd',
        }).addTo(mapInstanceRef.current);
      }

      // Clear existing markers
      markersRef.current.forEach(m => m.remove());
      markersRef.current = [];

      // Add markers
      const validEvents = events.filter(e => e.lat != null && e.lng != null);
      const bounds: [number, number][] = [];

      for (const ev of validEvents) {
        const icon = L.divIcon({
          html: pinSvg(ev.discipline || 'mixed'),
          className: 'event-pin',
          iconSize: [32, 40],
          iconAnchor: [16, 38],
          popupAnchor: [0, -36],
        });

        const details = [
          ev.discipline && (EVENT_DISCIPLINES[ev.discipline]?.label ?? ev.discipline),
          ev.level && (EVENT_LEVELS[ev.level] ?? ev.level),
        ].filter(Boolean).join(' · ');
        const site = ev.registration_url || ev.link_url || ev.source_url;
        const line = (text: string) => text ? `<div style="margin-top:4px;color:#555">${escapeHtml(text)}</div>` : '';

        const popup = `
          <div style="min-width:200px;font:500 14px/1.4 var(--font-ui)">
            <div style="font-size:15px;font-weight:600">${escapeHtml(ev.title)}</div>
            ${line(formatEventRange(ev))}
            ${line([ev.city, ev.country].filter(Boolean).join(' · '))}
            ${line(details)}
            ${site && /^https?:\/\//i.test(site) ? `<a href="${escapeHtml(site)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 0;color:#a84300;font-weight:600">Sito dell’evento</a>` : ''}
          </div>
        `;

        const marker = L.marker([ev.lat!, ev.lng!], { icon, title: ev.title, alt: ev.title })
          .addTo(mapInstanceRef.current!)
          .bindPopup(popup, { maxWidth: 280 });

        markersRef.current.push(marker);
        bounds.push([ev.lat!, ev.lng!]);
      }

      // Fit bounds to markers
      if (bounds.length > 0) {
        mapInstanceRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 8 });
      }
    })();

    return () => { cancelled = true; };
  }, [events]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  const noGeoCount = events.filter(e => e.lat == null || e.lng == null).length;

  return (
    <>
      <div ref={mapRef} className={styles.map} />
      <div className={styles.legend}>
        {Object.values(EVENT_DISCIPLINES).map(({ label, color }) => <span key={label}><i style={{ background: color }} />{label}</span>)}
        {noGeoCount > 0 && <span>{noGeoCount === 1 ? '1 evento non ha una posizione' : `${noGeoCount} eventi non hanno una posizione`}</span>}
      </div>
    </>
  );
}
