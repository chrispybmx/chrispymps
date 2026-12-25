/** Colonne pubbliche di un evento: niente dati di chi l'ha proposto. */
export const PUBLIC_EVENT_COLUMNS = 'id, title, description, location, city, event_date, date_end, cover_url, link_url, status, spot_id, slug, country, country_code, discipline, level, organizer, registration_url, source_url, lat, lng';

export const EVENT_DISCIPLINES: Record<string, { label: string; color: string }> = {
  park:     { label: 'Park',     color: '#ff6a00' },
  street:   { label: 'Street',   color: '#06b6d4' },
  flatland: { label: 'Flatland', color: '#a855f7' },
  race:     { label: 'Race',     color: '#10b981' },
  dirt:     { label: 'Dirt',     color: '#a16207' },
  mixed:    { label: 'Misto',    color: '#facc15' },
};

export const EVENT_LEVELS: Record<string, string> = {
  'uci-wc':        'Coppa del mondo UCI',
  'uci-wch':       'Mondiali UCI',
  'uci-cc':        'Campionato continentale',
  'uci-c1':        'UCI C1',
  'uci-c2':        'UCI C2',
  international:   'Internazionale',
  national:        'Nazionale',
  regional:        'Regionale',
  'local-jam':     'Jam locale',
};
