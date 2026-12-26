'use client';

import MapIcon from '@/components/MapIcon';
import 'leaflet/dist/leaflet.css';
import { NEWSLETTER_CONSENT_TEXT } from '@/lib/newsletter-consent';
import { readSpotDraft, saveSpotDraft, deleteSpotDraft, resumeDraft, type PlaceSource } from '@/lib/spot-draft';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { trackMetric } from '@/lib/product-metrics';
import { useLanguage } from '@/components/LanguageProvider';

import { useState, useEffect, useRef, useCallback } from 'react';
import { TIPI_SPOT, TIPI_SPOT_SELEZIONABILI, OSTACOLI, DIFFICOLTA, CONDIZIONI, DEBOUNCE_USERNAME_MS, GPS_TIMEOUT_MS } from '@/lib/constants';
import { geocodeForward, reverseGeocode } from '@/lib/geocoding';
import type { Ostacolo, SpotType, SpotMapPin } from '@/lib/types';
import PhotoUpload from './PhotoUpload';
import DateWheels from './DateWheels';
import { puoRicevereMarketing } from '@/lib/rider-profile';
import { useUser } from '@/hooks/useUser';
import { supabaseBrowser } from '@/lib/supabase-browser';
import { signIn, signUp, checkUsername, resetPassword } from '@/lib/auth-client';
import { parseCoordInput } from '@/lib/parse-coords';
import { createPhotoUploadBatch } from '@/lib/photo-upload-batch';
import { checkPhoto } from '@/lib/photo-check';
import { photoMetaFor, rememberPhotoMeta } from '@/lib/photo-meta';
import { justTaken, placeFromPhotos } from '@/lib/photo-place';
import { streetViewUrl } from '@/lib/street-view';
import { OSM_CREDIT, OSM_TILES } from '@/lib/map-tiles';
import { placeSign } from '@/lib/map-pins';
import { miniatura } from '@/lib/immagini';

interface AddSpotModalProps {
  open:        boolean;
  onClose:     () => void;
  initialLat?: number;
  initialLon?: number;
}

type Step    = 'posizione' | 'foto' | 'dettagli' | 'successo';
type AuthTab = 'accedi' | 'registrati';

const STEPS: Step[] = ['foto', 'posizione', 'dettagli'];
const STEP_LABEL: Record<Step, string> = {
  foto:      '1 · Foto',
  posizione: '2 · Posizione',
  dettagli:  '3 · Dettagli',
  successo:  '',
};
const STEP_LABEL_EN: Record<Step, string> = { foto: '1 · Photos', posizione: '2 · Location', dettagli: '3 · Details', successo: '' };

const BACK = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 12H5m6-6-6 6 6 6" /></svg>;

const inp: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box',
  background: 'var(--gray-700)', border: '1px solid var(--gray-600)',
  borderRadius: 4, color: 'var(--bone)', fontFamily: 'var(--font-mono)',
  fontSize: 16, padding: '10px 12px', 
};
const lbl: React.CSSProperties = {
  fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--gray-400)',
  display: 'block', marginBottom: 6,
};

/** Primo tentativo subito, poi due attese (il proxy risponde Retry-After: 2). */
const GEO_RETRY_DELAYS_MS = [0, 2000, 4000];
/** Limite prudente sotto i ~4,5 MB di corpo accettati da Vercel. */
const MAX_MULTIPART_BYTES = 4_000_000;
/** Oltre questo il controllo doppioni si arrende e il rider va avanti. */
const NEARBY_TIMEOUT_MS = 4000;

const placeIcon = (L: typeof import('leaflet')) => {
  const sign = placeSign();
  return L.divIcon({ html: sign.html, className: 'spot-pin', iconSize: sign.size, iconAnchor: sign.anchor });
};

/* ── Mappa preview con pin draggabile (Leaflet) ── */
function LocationMapPicker({
  lat, lon, onPick, height = 240,
}: {
  lat: number | null;
  lon: number | null;
  onPick: (lat: number, lon: number) => void;
  height?: number;
}) {
  const { text } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef       = useRef<import('leaflet').Map | null>(null);
  const markerRef    = useRef<import('leaflet').Marker | null>(null);
  const onPickRef    = useRef(onPick);
  useEffect(() => { onPickRef.current = onPick; });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;

    import('leaflet').then((L) => {
      if (cancelled || !containerRef.current) return;

      // Senza coordinate note: vista mondo (world-wide, niente Italy-first)
      const center: [number, number] = lat != null ? [lat, lon!] : [20, 0];
      const zoom = lat != null ? 15 : 2;

      const map = L.map(containerRef.current!, { center, zoom, zoomControl: true });
      L.tileLayer(OSM_TILES, {
        attribution: OSM_CREDIT,
        maxZoom: 19, className: 'osm-tiles',
      }).addTo(map);
      mapRef.current = map;

      const addMarker = (eLat: number, eLon: number) => {
        if (markerRef.current) {
          markerRef.current.setLatLng([eLat, eLon]);
        } else {
          const m = L.marker([eLat, eLon], { draggable: true, icon: placeIcon(L) }).addTo(map);
          markerRef.current = m;
          m.on('dragend', () => {
            const p = m.getLatLng();
            onPickRef.current(p.lat, p.lng);
          });
        }
        onPickRef.current(eLat, eLon);
      };

      if (lat != null && lon != null) addMarker(lat, lon);
      map.on('click', (e) => addMarker(e.latlng.lat, e.latlng.lng));
      /* La mappa nasce dentro un modale che si sta ancora aprendo: senza
         ricalcolare le dimensioni, tile e pin finiscono fuori posto e il
         trascinamento non risponde. */
      setTimeout(() => { if (!cancelled) mapRef.current?.invalidateSize(); }, 250);
    });

    return () => {
      cancelled = true;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; markerRef.current = null; }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || lat == null || lon == null) return;
    map.flyTo([lat, lon], 16, { duration: 0.6 });
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lon]);
    } else {
      import('leaflet').then((L) => {
        if (!mapRef.current) return;
        const m = L.marker([lat, lon], { draggable: true, icon: placeIcon(L) }).addTo(mapRef.current);
        markerRef.current = m;
        m.on('dragend', () => {
          const p = m.getLatLng();
          onPickRef.current(p.lat, p.lng);
        });
      });
    }
  }, [lat, lon]);

  return (
    <div style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', border: '1px solid var(--gray-600)' }}>
      <div ref={containerRef} style={{ width: '100%', height }} />
    </div>
  );
}

/* ══════════════════════════════════════════════
   MAIN COMPONENT
══════════════════════════════════════════════ */
const GUEST_DRAFT = 'ospite';

export default function AddSpotModal({ open, onClose, initialLat, initialLon }: AddSpotModalProps) {
  const { text } = useLanguage();
  const user      = useUser();
  const isLoading = user === undefined;

  const [step, setStep] = useState<Step>('foto');
  const [lat,  setLat]  = useState<number | null>(initialLat ?? null);
  const [lon,  setLon]  = useState<number | null>(initialLon ?? null);
  /* Da dove arriva il pin. Il ref serve a chi finisce dopo un'attesa (lettura
     della foto, GPS) e deve sapere cosa c'e' adesso, non quando e' partito. */
  const [placeSource, setPlaceSource] = useState<PlaceSource | null>(initialLat != null ? 'manual' : null);
  const placeRef = useRef<PlaceSource | null>(placeSource);
  const setPlace = useCallback((place: { lat: number; lon: number; source: PlaceSource } | null) => {
    ++gpsRequest.current;
    placeRef.current = place?.source ?? null;
    setLat(place?.lat ?? null); setLon(place?.lon ?? null); setPlaceSource(place?.source ?? null);
    setGpsState(place ? 'ok' : 'idle');
  }, []);

  /* Step 2 — posizione */
  /* Parte già su 'gps': chi aggiunge uno spot quasi sempre ci sta davanti.
     La schermata "come vuoi indicare la posizione?" chiedeva una decisione a
     uno in piedi sullo spot con la bici in mano — la risposta era ovvia. Il
     percorso manuale resta, in fondo e in piccolo. */
  const [locMode,     setLocMode]     = useState<'gps' | 'coords' | null>('gps');
  /* true quando il browser ha già il permesso: possiamo leggere la posizione
     senza far comparire nessun dialog, quindi zero tap. */
  const [geoPreGranted, setGeoPreGranted] = useState<boolean | null>(null);
  const [coordInput,  setCoordInput]  = useState('');
  const [coordError,  setCoordError]  = useState<string | null>(null);
  const [searching,   setSearching]   = useState(false);
  /* Il fix GPS puo' arrivare dopo 10 secondi: se nel frattempo il rider ha
     scelto la posizione a mano, quella lettura non deve sostituirla. */
  const gpsRequest = useRef(0);
  const [gpsState,    setGpsState]    = useState<'idle' | 'loading' | 'ok' | 'error' | 'denied' | 'timeout'>('idle');

  /* Step 1 — photos + pre-upload */
  const [photos, setPhotos] = useState<File[]>([]);
  const [preUploadedUrls, setPreUploadedUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const photoUploadBatch = useRef(createPhotoUploadBatch<File>());

  useEffect(() => {
    if (!open) {
      ++gpsRequest.current;
      photoUploadBatch.current.invalidate();
      setPreUploadedUrls([]); setUploading(false); setUploadError(null);
    }
    const batch = photoUploadBatch.current;
    return () => batch.invalidate();
  }, [open]);

  /* Un GPS letto in un'apertura precedente e mai confermato non vale piu'. */
  const wasOpen = useRef(false);
  useEffect(() => {
    /* Dal percorso sessione il genitore chiude senza passare da handleClose:
       si ripartirebbe dalla schermata «inviato». */
    if (open && !wasOpen.current && step === 'successo') clearForm();
    if (open && !wasOpen.current && step !== 'dettagli' && placeRef.current === 'gps') setPlace(null);
    wasOpen.current = open;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al passaggio chiuso → aperto
  }, [open]);

  const metricOpen = useRef(false);
  useEffect(() => {
    if (open && !metricOpen.current) trackMetric('contribution_open', 'add');
    metricOpen.current = open;
  }, [open]);

  /* Compress image client-side before upload (5MB → ~300KB) */
  const compressImage = useCallback(async (file: File): Promise<Blob> => {
    const MAX_DIM = 1920;
    const QUALITY = 0.8;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => resolve(blob ?? file),
          'image/jpeg',
          QUALITY
        );
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => resolve(file); // fallback: send original
      img.src = URL.createObjectURL(file);
    });
  }, []);

  /* Foto gia' caricate: aggiungerne una non deve rimandare tutte le altre,
     altrimenti alla quinta si superava il limite di upload per IP. */
  const uploadedPhotos = useRef(new WeakMap<File, string>());
  useEffect(() => { uploadedPhotos.current = new WeakMap(); }, [user?.id]);

  /* Una richiesta per foto: tutte insieme superano il limite di Vercel (~4,5 MB). */
  const uploadPhotos = useCallback((files: File[]) => {
    const sessionRequest = Promise.resolve().then(() => supabaseBrowser().auth.getSession());
    const uploaded = uploadedPhotos.current;
    return photoUploadBatch.current.run(files, async file => {
      const known = uploaded.get(file);
      if (known) return known;
      const { data: { session } } = await sessionRequest;
      if (!session?.access_token) return null;
      const compressed = await compressImage(file);
      const fd = new FormData();
      fd.append('file', new File([compressed], file.name, { type: 'image/jpeg' }));
      fd.append('access_token', session.access_token);
      fd.append('purpose', 'general');
      const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
      const j = await res.json();
      if (!res.ok || !j.ok) return null;
      uploaded.set(file, j.url);
      return j.url;
    });
  }, [compressImage]);

  /* Step 3 */
  const [name,        setName]        = useState('');
  const [type,        setType]        = useState<SpotType | ''>('');
  /* Cosa c'e' sullo spot. Separato dal tipo perche' un bank puo' stare contro
     un muro in centro o dentro un park: l'ostacolo non dice dove sei. */
  const [ostacoli,    setOstacoli]    = useState<Ostacolo[]>([]);
  const [description, setDescription] = useState('');
  const [notes,       setNotes]       = useState('');
  const [difficulty,  setDifficulty]  = useState<string>('');

  /* Submit */
  const [submitting, setSubmitting] = useState(false);
  const [error,      setError]      = useState<string | null>(null);

  /* Auth */
  const [authTab,      setAuthTab]      = useState<AuthTab>('accedi');
  const [authError,    setAuthError]    = useState<string | null>(null);
  const [authLoading,  setAuthLoading]  = useState(false);
  const [authDone,     setAuthDone]     = useState<'ok' | 'confirm_email' | null>(null);
  const [regUsername,  setRegUsername]  = useState('');
  const [regEmail,     setRegEmail]     = useState('');
  const [regPassword,  setRegPassword]  = useState('');
  const [usernameOk,   setUsernameOk]   = useState<boolean | null>(null);
  const [checkingUn,   setCheckingUn]   = useState(false);
  const [loginEmail,    setLoginEmail]    = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [resetSent,     setResetSent]     = useState(false);
  const [resetLoading,  setResetLoading]  = useState(false);
  const [birthDate, setBirthDate] = useState('');
  const [newsletterMessage, setNewsletterMessage] = useState('');
  const [newsletterOptIn2, setNewsletterOptIn2] = useState(false);

  /* Nearby spots — duplicate detection */
  interface NearbySpot { id: string; slug: string; name: string; type: SpotType; city?: string; condition: string; distance: number; spot_photos?: { url: string; position: number }[] }
  const [nearbySpots, setNearbySpots] = useState<NearbySpot[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyDismissed, setNearbyDismissed] = useState(false);
  const [nearbyError, setNearbyError] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(false);

  /* Reverse geocode → auto-popola città + paese */
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const geoRequest = useRef<AbortController | null>(null);
  const [geoFailed, setGeoFailed] = useState(false);
  /* Il proxy di geocoding ha uno slot condiviso da tutti: un 429 e' normale
     quando qualcun altro cerca nello stesso secondo. Si riprova, e se va male
     lo si dice invece di mandare lo spot senza citta' (slug "-italy-"). */
  const fetchCity = useCallback(async (eLat: number, eLon: number) => {
    geoRequest.current?.abort();
    const controller = new AbortController(); geoRequest.current = controller;
    setCity(''); setCountry(''); setCountryCode(''); setGeoFailed(false);
    for (const wait of GEO_RETRY_DELAYS_MS) {
      if (wait) await new Promise(resolve => setTimeout(resolve, wait));
      if (controller.signal.aborted) return;
      try {
        const geo = await reverseGeocode(eLat, eLon, controller.signal);
        if (controller.signal.aborted) return;
        setCity(geo.city ?? ''); setCountry(geo.country ?? ''); setCountryCode(geo.countryCode ?? '');
        return;
      } catch { /* riprova */ }
    }
    if (!controller.signal.aborted) setGeoFailed(true);
  }, []);
  useEffect(() => () => geoRequest.current?.abort(), []);

  /* Pre-upload photos as soon as selected — runs in background while the user goes on */
  const handlePhotosChange = useCallback(async (files: File[]) => {
    setPhotos(files);
    photoUploadBatch.current.invalidate();
    setPreUploadedUrls([]); setUploading(false); setUploadError(null);
    /* La foto propone il pin, ma non tocca quello scelto dal rider. */
    if (placeRef.current === null || placeRef.current === 'photo') {
      const found = placeFromPhotos(files.map(photoMetaFor));
      if (found) { setPlace({ ...found, source: 'photo' }); void fetchCity(found.lat, found.lon); }
      else if (placeRef.current === 'photo') setPlace(null);
    }
    if (!user || files.length === 0) return;

    setUploading(true);
    const result = await uploadPhotos(files);
    if (!result) return; // The selection changed or the dialog closed while uploading.
    setUploading(false);
    setPreUploadedUrls(result.urls);
    if (result.failed) setUploadError(text("Caricamento foto incompleto. I file sono ancora selezionati: riprova oppure invia lo spot per ricaricarli tutti.", "Some photos did not upload. Your files are still selected: retry, or submit the spot to upload them all again."));
  }, [user, uploadPhotos, text, setPlace, fetchCity]);

  /* Sync initialLat/Lon */
  useEffect(() => {
    if (initialLat != null && initialLon != null) {
      setPlace({ lat: initialLat, lon: initialLon, source: 'manual' });
      fetchCity(initialLat, initialLon);
    }
  }, [initialLat, initialLon, fetchCity, setPlace]);

  /* Never display a duplicate check from an older position. */
  useEffect(() => {
    const controller = new AbortController();
    setNearbySpots([]); setNearbyDismissed(false); setNearbyError(false);
    if (!open || lat == null || lon == null) { setNearbyLoading(false); return; }
    setNearbyLoading(true);
    /* Con poco segnale «Avanti» non compariva mai: dopo qualche secondo si
       sblocca, e se la risposta arriva tardi l'avviso doppioni esce lo stesso. */
    const timer = setTimeout(() => { setNearbyError(true); setNearbyLoading(false); }, NEARBY_TIMEOUT_MS);
    fetch(`/api/spots/nearby?lat=${lat}&lon=${lon}&radius=150`, { signal: controller.signal })
      .then(async r => { const j = await r.json(); if (!r.ok || !j.ok) throw new Error(); if (!controller.signal.aborted) { setNearbyError(false); setNearbySpots(j.data ?? []); } })
      .catch(() => { if (!controller.signal.aborted) setNearbyError(true); })
      .finally(() => { clearTimeout(timer); if (!controller.signal.aborted) setNearbyLoading(false); });
    return () => { clearTimeout(timer); controller.abort(); };
  }, [lat, lon, open]);

  /* Chi non ha ancora un account compila lo stesso: la bozza e' dell'ospite e
     passa all'account quando accede per inviare. */
  const owner = user === undefined ? null : user?.id ?? GUEST_DRAFT;
  const [draftOwner, setDraftOwner] = useState<string | null>(null);
  const submitAfterAuth = useRef(false);
  const [draftStatus, setDraftStatus] = useState<'saved' | 'saving' | 'error' | ''>('');
  const [discardOpen, setDiscardOpen] = useState(false);
  const draftGeneration = useRef(0);
  useEffect(() => {
    if (!owner) return;
    let active = true;
    const hasContent = photos.length > 0 || !!name || !!type || !!description || !!notes || step !== 'foto';
    if (owner !== GUEST_DRAFT && draftOwner === GUEST_DRAFT && hasContent) {
      /* Accesso fatto a meta' modulo: quello che c'e' a schermo resta com'e'. */
      setDraftOwner(owner); setNeedsAuth(false);
      void deleteSpotDraft(GUEST_DRAFT).catch(() => {});
      return;
    }
    setDraftOwner(null); setNeedsAuth(false);
    const read = async () => {
      if (owner === GUEST_DRAFT) return readSpotDraft(owner);
      /* Account confermato via email: la pagina e' nuova, la bozza e' ancora dell'ospite. */
      const guest = await readSpotDraft(GUEST_DRAFT);
      if (!guest) return readSpotDraft(owner);
      await saveSpotDraft(owner, guest); await deleteSpotDraft(GUEST_DRAFT);
      return guest;
    };
    read().then(draft => {
      if (!active) return;
      /* Un punto chiesto esplicitamente (sessione, mappa) vince sulla bozza. */
      const requestedPoint = initialLat != null && initialLon != null;
      const resumed = draft ? resumeDraft(draft) : null;
      setStep(resumed?.step ?? 'foto');
      if (!requestedPoint) setPlace(resumed?.place ?? null);
      if (!requestedPoint) { setCity(draft?.city ?? ''); setCountry(draft?.country ?? ''); setCountryCode(draft?.countryCode ?? ''); }
      setName(draft?.name ?? ''); setType(draft?.type ?? ''); setOstacoli(draft?.ostacoli ?? []);
      setDescription(draft?.description ?? ''); setNotes(draft?.notes ?? ''); setDifficulty(draft?.difficulty ?? '');
      const restored = draft?.photos ?? [];
      restored.forEach((file, i) => { const meta = draft?.photoMeta?.[i]; if (meta) rememberPhotoMeta(file, meta); });
      setPhotos(restored); setDraftOwner(owner);
      if (draft) setDraftStatus('saved');
    }).catch(() => { if (active) { setDraftOwner(owner); setDraftStatus('error'); } });
    return () => { active = false; };
  // The draft belongs to an account (or the guest), never to a login token refresh.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner]);
  useEffect(() => {
    if (!draftOwner || draftOwner !== owner || step === 'successo') return;
    if (lat == null && lon == null && !name && !photos.length && !description && !notes && !type) return;
    const generation = ++draftGeneration.current;
    setDraftStatus('saving');
    saveSpotDraft(draftOwner, { updatedAt: Date.now(), step, lat, lon, city, country, countryCode, name, type, ostacoli, description, notes, difficulty, photos, photoMeta: photos.map(photoMetaFor), placeSource })
      .then(() => { if (generation === draftGeneration.current) setDraftStatus('saved'); })
      .catch(() => { if (generation === draftGeneration.current) setDraftStatus('error'); });
  }, [draftOwner, owner, step, lat, lon, city, country, countryCode, name, type, ostacoli, description, notes, difficulty, photos, placeSource]);

  /* Reset */
  const clearForm = () => {
    photoUploadBatch.current.invalidate();
    ++draftGeneration.current;
    setDraftStatus(''); setDiscardOpen(false); setDifficulty('');
    setStep('foto');
    setPlace(null); setCity(''); setCountry(''); setCountryCode('');
    /* 'gps' e non null: il selettore di metodo non esiste più, quindi null
       lascerebbe il passo posizione completamente vuoto alla riapertura. */
    setLocMode('gps');
    setGeoPreGranted(null); // ricontrolla il permesso alla prossima apertura
    setCoordInput(''); setCoordError(null);
    setPhotos([]);
    setName(''); setType(''); setOstacoli([]); setDescription(''); setNotes('');
    setError(null); setSubmitting(false);
    setNearbySpots([]); setNearbyDismissed(false);
    setPreUploadedUrls([]); setUploading(false); setUploadError(null);
    setAuthError(null); setAuthDone(null); setNeedsAuth(false); submitAfterAuth.current = false;
    setRegUsername(''); setRegEmail(''); setRegPassword('');
    setLoginEmail(''); setLoginPassword('');
  };
  const discardDraft = () => {
    clearForm();
    if (owner) void deleteSpotDraft(owner).catch(() => setDraftStatus('error'));
    onClose();
  };
  const handleClose = () => {
    if (submitting) return;
    if (step === 'successo') { discardDraft(); return; }
    setDiscardOpen(false); setNeedsAuth(false); submitAfterAuth.current = false; onClose();
  };
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // Ogni passo parte dall'alto, anche se il precedente era stato fatto scorrere.
  useEffect(() => { bodyRef.current?.scrollTo(0, 0); }, [step, needsAuth]);
  useDialogFocus(open, dialogRef, handleClose);

  /* Parse input (URL o coordinate) — supporta anche link corti maps.app.goo.gl */
  const handleConfirmCoords = async () => {
    const request = ++gpsRequest.current;
    setCoordError(null);

    const trimmed = coordInput.trim();

    // Link corto Google Maps → risolvi server-side
    const isShortLink =
      trimmed.startsWith('https://maps.app.goo.gl/') ||
      trimmed.startsWith('https://goo.gl/maps/');

    if (isShortLink) {
      setCoordError(text("Risolvo il link…", "Opening the map link…"));
      try {
        const res = await fetch(`/api/resolve-gmaps?url=${encodeURIComponent(trimmed)}`);
        const json = await res.json();
        if (request !== gpsRequest.current) return;
        if (!json.ok) {
          setCoordError(json.error ?? text("Impossibile risolvere il link. Prova con le coordinate dirette.", "Could not read this link. Try entering the coordinates directly."));
          return;
        }
        setCoordError(null);
        setPlace({ lat: json.lat, lon: json.lon, source: 'manual' });
        fetchCity(json.lat, json.lon);
        return;
      } catch {
        setCoordError(text("Errore di rete. Prova con le coordinate dirette.", "Connection error. Try entering the coordinates directly."));
        return;
      }
    }

    // URL lungo o coordinate testuali
    const parsed = parseCoordInput(trimmed);
    if (!parsed) {
      if (/^https?:/i.test(trimmed) || !/[a-zà-ÿ]{2}/i.test(trimmed)) {
        setCoordError(text("Formato non riconosciuto. Scrivi un indirizzo, incolla il link di Google Maps o usa \"lat, lon\".", "Format not recognised. Enter an address, paste a Google Maps link or use \"lat, lon\"."));
        return;
      }
      setSearching(true);
      try {
        const [found] = await geocodeForward(trimmed, { limit: 1 });
        if (request !== gpsRequest.current) return;
        if (!found) { setCoordError(text("Indirizzo non trovato. Aggiungi la città o incolla il link di Google Maps.", "Address not found. Add the city or paste a Google Maps link.")); return; }
        setPlace({ lat: found.lat, lon: found.lon, source: 'address' });
      } catch {
        if (request === gpsRequest.current) setCoordError(text("Ricerca non disponibile. Riprova o incolla il link di Google Maps.", "Search is unavailable. Try again or paste a Google Maps link."));
      } finally { setSearching(false); }
      return;
    }
    const { lat: pLat, lon: pLon } = parsed;
    if (pLat < -90 || pLat > 90 || pLon < -180 || pLon > 180) {
      setCoordError(text("Coordinate non valide.", "Invalid coordinates."));
      return;
    }
    setPlace({ lat: pLat, lon: pLon, source: 'manual' });
    fetchCity(pLat, pLon);
  };

  /* ── Permesso posizione: già concesso? ──
     Se il browser ha già il permesso possiamo leggere la posizione senza che
     compaia nessun dialog — quindi la prendiamo da soli e l'utente non tocca
     niente. Se NON è concesso non spariamo il dialog a sorpresa: chi se lo
     vede arrivare senza contesto tocca "Blocca" d'istinto, e il browser se lo
     ricorda per sempre. In quel caso mostriamo una riga di spiegazione e un
     bottone solo. */
  useEffect(() => {
    if (!open || geoPreGranted !== null) return;
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      setGeoPreGranted(false); // niente Permissions API (Safari vecchi) → chiediamo
      return;
    }
    let cancelled = false;
    navigator.permissions.query({ name: 'geolocation' as PermissionName })
      .then(res => { if (!cancelled) setGeoPreGranted(res.state === 'granted'); })
      .catch(() => { if (!cancelled) setGeoPreGranted(false); });
    return () => { cancelled = true; };
  }, [open, geoPreGranted]);

  /* Permesso già dato e foto appena scattata → posizione presa da sola, zero
     tap. Con una foto vecchia no: il rider può essere a casa, e il pin
     finirebbe lì senza che se ne accorga. */
  useEffect(() => {
    if (!open || draftOwner !== owner) return;
    if (geoPreGranted !== true) return;
    if (locMode !== 'gps' || step === 'successo') return;
    if (!justTaken(photos.map(photoMetaFor))) return;
    if (lat != null || lon != null) return;
    if (gpsState !== 'idle') return;
    getGPS();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, geoPreGranted, locMode, lat, lon, gpsState, draftOwner, owner, photos, step]);

  const chooseCoords = () => { ++gpsRequest.current; setGpsState('idle'); setLocMode('coords'); };

  /* GPS */
  const getGPS = () => {
    if (!navigator.geolocation) { setGpsState('error'); return; }
    setGpsState('loading');
    const request = ++gpsRequest.current;
    navigator.geolocation.getCurrentPosition(
      pos => {
        if (request !== gpsRequest.current) return;
        const { latitude, longitude } = pos.coords;
        setPlace({ lat: latitude, lon: longitude, source: 'gps' });
        navigator.vibrate?.(15);
        fetchCity(latitude, longitude);
      },
      (err) => {
        if (request !== gpsRequest.current) return;
        if (err.code === 1) setGpsState('denied');       // utente ha negato
        else if (err.code === 3) setGpsState('timeout'); // timeout
        else setGpsState('error');                        // non disponibile
      },
      { enableHighAccuracy: true, timeout: GPS_TIMEOUT_MS, maximumAge: 0 }
    );
  };

  /* Submit */
  const handleSubmit = async () => {
    if (submitting || !name.trim() || !type || lat == null || lon == null) return;
    if (!user) { submitAfterAuth.current = true; setAuthError(null); setNeedsAuth(true); return; }
    setSubmitting(true); setError(null);
    try {
      const { data: { session } } = await supabaseBrowser().auth.getSession();
      if (!session?.access_token) {
        setNeedsAuth(true);
        setAuthError(text("Accedi di nuovo. La bozza è conservata.", "Sign in again. Your draft is preserved."));
        return;
      }
      // Only a complete upload of this exact selection can replace its files.
      let photoUrls = photoUploadBatch.current.urlsFor(photos);
      if (!photoUrls) {
        // Bozza ripristinata o caricamento fallito: si ricarica una foto alla volta.
        const uploaded = await uploadPhotos(photos);
        setUploading(false);
        if (uploaded && !uploaded.failed) { photoUrls = uploaded.urls; setPreUploadedUrls(uploaded.urls); setUploadError(null); }
      }
      const photo_checks = photos.map((p) => checkPhoto(photoMetaFor(p), { lat, lon }));

      let res: Response;
      if (photoUrls) {
        // Fast path: photos already uploaded, just send URLs
        res = await fetch('/api/submit-spot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(), type, lat, lon,
            ostacoli,
            city: city || undefined,
            country: country || undefined,
            country_code: countryCode || undefined,
            description: description || undefined,
            guardians: notes || undefined,
            difficulty: difficulty || undefined,
            photo_urls: photoUrls,
            photo_checks,
            access_token: session.access_token,
          }),
        });
      } else {
        // Fallback: send files in FormData, only when they fit in one request
        if (photos.reduce((total, photo) => total + photo.size, 0) > MAX_MULTIPART_BYTES) {
          throw new Error(text("Le foto non sono state caricate. Controlla la connessione e riprova: la bozza è salva.", "Your photos did not upload. Check your connection and try again: your draft is safe."));
        }
        const fd = new FormData();
        fd.append('data', JSON.stringify({
          name: name.trim(), type, lat, lon,
          ostacoli,
          city: city || undefined,
          country: country || undefined,
          country_code: countryCode || undefined,
          description: description || undefined,
          guardians: notes || undefined,
          difficulty: difficulty || undefined,
          photo_checks,
          access_token: session.access_token,
        }));
        photos.forEach((p, i) => fd.append(`photo_${i}`, p));
        res = await fetch('/api/submit-spot', { method: 'POST', body: fd });
      }
      // Un errore della piattaforma (413, 504) risponde in HTML, non in JSON.
      const json = await res.json().catch(() => ({ ok: false }));
      if (!json.ok) throw new Error(json.error ?? text("Errore durante l'invio. Riprova.", "Could not submit the spot."));
      navigator.vibrate?.([30, 60, 30]);
      trackMetric('contribution_sent', 'add');
      ++draftGeneration.current;
      if (user?.id) await deleteSpotDraft(user.id).catch(() => {});
      setStep('successo');
    } catch (err) {
      setError(err instanceof Error ? err.message : text("Errore sconosciuto. Riprova.", "Something went wrong. Try again."));
    } finally { setSubmitting(false); }
  };

  /* Il rider ha gia' premuto Invia: dopo l'accesso lo spot parte da solo. */
  useEffect(() => {
    if (!submitAfterAuth.current || !user || needsAuth || draftOwner !== user.id) return;
    submitAfterAuth.current = false;
    void handleSubmit();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, needsAuth, draftOwner]);

  /* Auth handlers */
  const unDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkedName = useRef('');
  useEffect(() => () => { if (unDebounce.current) clearTimeout(unDebounce.current); }, []);
  const onUsernameChange = (val: string) => {
    const clean = val.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 30);
    setRegUsername(clean); setUsernameOk(null);
    checkedName.current = clean;
    if (unDebounce.current) clearTimeout(unDebounce.current);
    if (clean.length < 3) return;
    setCheckingUn(true);
    unDebounce.current = setTimeout(async () => {
      try { const free = await checkUsername(clean); if (checkedName.current === clean) setUsernameOk(free); }
      catch { if (checkedName.current === clean) setAuthError(text('Verifica username non disponibile. Riprova.', 'Username check unavailable. Try again.')); }
      finally { if (checkedName.current === clean) setCheckingUn(false); }
    }, DEBOUNCE_USERNAME_MS);
  };

  const handleSignUp = async () => {
    if (!regUsername || !regEmail || !regPassword) { setAuthError(text("Compila tutti i campi.", "Complete all fields.")); return; }
    if (regUsername.length < 3) { setAuthError(text("Username min 3 caratteri.", "Your username must be at least 3 characters.")); return; }
    if (regPassword.length < 6) { setAuthError(text("Password min 6 caratteri.", "Your password must be at least 6 characters.")); return; }
    if (!birthDate) { setAuthError(text("Manca la data di nascita.", "Enter your date of birth.")); return; }
    setAuthLoading(true); setAuthError(null);
    try { const result = await signUp(regEmail, regPassword, regUsername, { returnTo: "/map?add=1", newsletter: newsletterOptIn2 && puoRicevereMarketing(birthDate), birthDate, onNewsletterResult: setNewsletterMessage }); setAuthDone(result); if (result === 'ok') setNeedsAuth(false); }
    catch (e) { setAuthError(e instanceof Error ? e.message : text("Errore sconosciuto", "Something went wrong.")); }
    finally { setAuthLoading(false); }
  };

  const handleSignIn = async () => {
    if (!loginEmail || !loginPassword) { setAuthError(text("Inserisci email e password.", "Enter your email and password.")); return; }
    setAuthLoading(true); setAuthError(null);
    try { await signIn(loginEmail, loginPassword); setNeedsAuth(false); }
    catch (e) { setAuthError(e instanceof Error ? e.message : text("Errore sconosciuto", "Something went wrong.")); }
    finally { setAuthLoading(false); }
  };

  if (!open) return null;

  const hasCoords  = lat != null && lon != null;
  const metas      = photos.map(photoMetaFor);
  const photoPlace = placeFromPhotos(metas);
  const freshPhoto = justTaken(metas);
  const stepIndex  = STEPS.indexOf(step as Step);
  const showSteps  = !isLoading && !needsAuth && step !== 'successo';
  const draft = showSteps && (photos.length > 0 || draftStatus === 'error') && (
    <div className="cm-add-draft">
      <p role="status">{draftStatus === 'saving' ? text('Salvataggio bozza…', 'Saving draft…') : draftStatus === 'error' ? text('Bozza conservata solo finché resti nella pagina: il dispositivo non permette il salvataggio.', 'Draft kept only while this page stays open: device storage is unavailable.') : text('Bozza salvata qui per 7 giorni, foto comprese.', 'Draft saved here for 7 days, photos included.')}</p>
      {discardOpen
        ? <div><span>{text('Eliminare foto e dati della bozza?', 'Delete this draft and its photos?')}</span> <button type="button" className="cm-text-button" onClick={discardDraft}>{text('Elimina bozza', 'Delete draft')}</button><button type="button" className="cm-text-button" onClick={() => setDiscardOpen(false)}>{text('Continua a modificare', 'Keep editing')}</button></div>
        : <button type="button" className="cm-text-button" onClick={() => setDiscardOpen(true)}>{text('Elimina bozza', 'Delete draft')}</button>}
    </div>
  );

  return (
    <>
      <div onClick={handleClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(20,18,15,0.28)', zIndex: 69 }}
        aria-hidden />

      <div ref={dialogRef} role="dialog" aria-modal aria-label={text("Aggiungi spot BMX", "Add a BMX spot")} className="cm-add-sheet">
        <div className="bottom-sheet-handle" />

        <div className="cm-add-head">
          <h2>{text("Aggiungi spot", "Add spot")}</h2>
          {showSteps && <span>{text(STEP_LABEL[step], STEP_LABEL_EN[step])}</span>}
          <button type="button" onClick={handleClose} className="cm-add-close" aria-label={text("Chiudi", "Close")}><MapIcon name="close" size={20} /></button>
        </div>

        {showSteps && (
          <div className="cm-add-progress" aria-hidden>
            {STEPS.filter(s => s !== 'successo').map((s, i) => <i key={s} data-done={i <= stepIndex} />)}
          </div>
        )}

        <div ref={bodyRef} className="cm-add-body">

          {newsletterMessage && <p role="status">{newsletterMessage}</p>}
          {/* Loading */}
          {isLoading && (
            <div style={{ textAlign: 'center', padding: '48px 0', fontFamily: 'var(--font-mono)', color: 'var(--gray-400)' }}>
              {text("Caricamento...", "Loading...")}
            </div>
          )}

          {/* ══ AUTH GATE ══ */}
          {!isLoading && needsAuth && (
            authDone === 'confirm_email' ? (
              <div style={{ textAlign: 'center', padding: '32px 0 40px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, color: 'var(--add-accent)', marginBottom: 10 }}>{text("Controlla la tua email", "Check your email")}</div>
                <p style={{ color: 'var(--bone)', lineHeight: 1.6, marginBottom: 24 }}>
                  {text("Link inviato a", "Link sent to")} <strong style={{ color: 'var(--add-accent)' }}>{regEmail}</strong>.<br />
                  {text("Aprilo da questo dispositivo: ritrovi lo spot già compilato, pronto da inviare.", "Open it on this device: your spot will be waiting, ready to send.")}
                </p>
                <button onClick={() => { setAuthDone(null); setAuthTab('accedi'); }} className="btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                  {text("Vai ad Accedi", "Go to sign-in")}
                </button>
              </div>
            ) : (
              <div>
                <h3 style={{ font: 'var(--type-sheet)', color: 'var(--bone)', margin: '0 0 6px' }}>{text('Ultimo passo: accedi', 'Last step: sign in')}</h3>
                <p style={{ color: 'var(--gray-300)', fontSize: 15, lineHeight: 1.5, margin: '0 0 12px' }}>
                  {text('Lo spot è pronto e salvato su questo dispositivo. Esce col tuo @username.', 'Your spot is ready and saved on this device. It goes out with your @username.')}
                </p>
                <button type="button" className="cm-text-button" style={{ marginBottom: 12 }} onClick={() => { submitAfterAuth.current = false; setNeedsAuth(false); }}>{text('← Torna allo spot', '← Back to your spot')}</button>

                <div className="cm-add-tabs">
                  {(['accedi', 'registrati'] as AuthTab[]).map(t => (
                    <button key={t} type="button" aria-pressed={authTab === t} onClick={() => { setAuthTab(t); setAuthError(null); }}>
                      {t === 'accedi' ? text("Accedi", "Sign in") : text("Registrati", "Sign up")}
                    </button>
                  ))}
                </div>

                {authTab === 'accedi' && (
                  <div style={{ display: 'grid', gap: 14 }}>
                    <div><label htmlFor="add-field-1" style={lbl}>Email</label><input id="add-field-1" type="email" style={inp} value={loginEmail} onChange={e => setLoginEmail(e.target.value)} placeholder={text("la-tua@email.com", "you@email.com")} onKeyDown={e => e.key === 'Enter' && handleSignIn()} /></div>
                    <div><label htmlFor="add-field-2" style={lbl}>Password</label><input id="add-field-2" type="password" style={inp} value={loginPassword} onChange={e => setLoginPassword(e.target.value)} placeholder="••••••••" onKeyDown={e => e.key === 'Enter' && handleSignIn()} /></div>
                    {authError && <ErrBox msg={authError} />}
                    {resetSent && (
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--add-ok)', background: 'rgba(0,200,81,0.08)', border: '1px solid rgba(0,200,81,0.2)', borderRadius: 6, padding: '10px 14px' }}>
                        {text("Email inviata! Controlla la casella e clicca il link per reimpostare la password. Scade in 1 ora.", "Email sent! Check your inbox and follow the password reset link. It expires in 1 hour.")}
                      </div>
                    )}
                    <button onClick={handleSignIn} disabled={authLoading} className="btn-primary" style={{ width: '100%', justifyContent: 'center', opacity: authLoading ? 0.6 : 1 }}>
                      {authLoading ? text("Accesso...", "Signing in...") : text("Accedi", "Sign in")}
                    </button>
                    <div className="cm-add-links">
                      <p>
                        {text("Non hai un account?", "No account yet?")}{' '}
                        <button onClick={() => { setAuthTab('registrati'); setAuthError(null); }} type="button" className="cm-text-button">
                          {text("Registrati →", "Sign up →")}
                        </button>
                      </p>
                      <button
                        disabled={resetLoading}
                        onClick={async () => {
                          if (!loginEmail) { setAuthError(text("Inserisci la tua email per reimpostare la password.", "Enter your email to reset your password.")); return; }
                          setResetLoading(true); setAuthError(null);
                          try { await resetPassword(loginEmail); setResetSent(true); }
                          catch (e: any) { setAuthError(e.message); }
                          finally { setResetLoading(false); }
                        }} type="button" className="cm-text-button">
                        {resetLoading ? '…' : text("Password dimenticata?", "Forgot password?")}
                      </button>
                    </div>
                  </div>
                )}

                {authTab === 'registrati' && (
                  <div style={{ display: 'grid', gap: 14 }}>
                    <div>
                      <label htmlFor="add-username" style={lbl}>Username *</label>
                      <div style={{ position: 'relative' }}>
                        <input id="add-username" type="text"
                          style={{ ...inp, paddingLeft: 28, borderColor: usernameOk === false ? 'var(--add-bad)' : usernameOk === true ? 'var(--add-ok)' : 'var(--gray-600)' }}
                          value={regUsername} onChange={e => onUsernameChange(e.target.value)}
                          placeholder={text("es. chrispy_bmx", "e.g. chrispy_bmx")} maxLength={30} />
                        <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)', fontFamily: 'var(--font-mono)', fontSize: 14 }}>@</span>
                        {checkingUn && <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)', fontSize: 14 }}>...</span>}
                        {!checkingUn && usernameOk === true  && <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--add-ok)' }}>✓</span>}
                        {!checkingUn && usernameOk === false && <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--add-bad)' }}>✗</span>}
                      </div>
                      {usernameOk === false && <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--add-bad)', marginTop: 2 }}>{text("Username già in uso", "Username already taken")}</div>}
                    </div>
                    <div><label htmlFor="add-field-3" style={lbl}>Email *</label><input id="add-field-3" type="email" style={inp} value={regEmail} onChange={e => setRegEmail(e.target.value)} placeholder={text("la-tua@email.com", "you@email.com")} /></div>
                    <div><label htmlFor="add-field-4" style={lbl}>{text("Password * (min 6 caratteri)", "Password * (at least 6 characters)")}</label><input id="add-field-4" type="password" style={inp} value={regPassword} onChange={e => setRegPassword(e.target.value)} placeholder="••••••••" onKeyDown={e => e.key === 'Enter' && handleSignUp()} /></div>
                    <div>
                      <label style={lbl}>{text("Data di nascita *", "Date of birth *")}</label>
                      <DateWheels value={birthDate} onChange={setBirthDate} annoMin={1920} />
                      <small style={{ color: 'var(--gray-400)' }}>{text('Privata. Non viene mostrata nel profilo.', 'Private. Not shown on your profile.')}</small>
                    </div>
                    {(!birthDate || puoRicevereMarketing(birthDate)) && <div style={{ padding: '10px 14px', background: 'rgba(255,255,255,0.6)', border: '1px solid var(--gray-700)', borderRadius: 14 }}>
                      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
                        <input type="checkbox" checked={newsletterOptIn2} onChange={e => setNewsletterOptIn2(e.target.checked)}
                          style={{ marginTop: 1, accentColor: 'var(--orange)', width: 18, height: 18, flexShrink: 0 }} />
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--bone)', lineHeight: 1.5 }}>
                          {NEWSLETTER_CONSENT_TEXT} <span style={{ fontSize: 14, color: 'var(--gray-400)' }}>{text("(facoltativo, disiscrizione con un click)", "(optional, unsubscribe with one click)")}</span>
                        </span>
                      </label>
                    </div>}
                    {authError && <ErrBox msg={authError} />}
                    <button onClick={handleSignUp} disabled={authLoading || usernameOk === false} className="btn-primary"
                      style={{ width: '100%', justifyContent: 'center', opacity: (authLoading || usernameOk === false) ? 0.6 : 1 }}>
                      {authLoading ? text("Registrazione...", "Creating account...") : text("Crea account", "Create account")}
                    </button>
                    <p style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--gray-400)', textAlign: 'center', lineHeight: 1.6, margin: 0 }}>
                      {text('Creando l’account accetti le', 'By creating an account you accept the')}{' '}
                      <a href="/regole" target="_blank" rel="noopener" style={{ color: 'var(--add-accent)', textDecoration: 'underline' }}>{text('regole', 'rules')}</a>{' '}{text('e i', 'and the')}{' '}
                      <a href="/termini" target="_blank" rel="noopener" style={{ color: 'var(--add-accent)', textDecoration: 'underline' }}>{text('Termini d’uso', 'Terms of use')}</a>.{' '}
                      {text('Leggi l’', 'Read the ')}
                      <a href="/privacy" target="_blank" rel="noopener" style={{ color: 'var(--add-accent)', textDecoration: 'underline' }}>{text('informativa privacy', 'privacy notice')}</a>.
                    </p>
                  </div>
                )}
              </div>
            )
          )}

          {/* ══ STEP 2 — POSIZIONE ══ */}
          {!isLoading && !needsAuth && step === 'posizione' && (
            <div style={{ display: 'grid', gap: 16 }}>

              {/* ── GPS path ── */}
              {locMode === 'gps' && !hasCoords && (
                <div style={{ display: 'grid', gap: 12 }}>
                  {gpsState === 'idle' && (
                    /* Permesso già concesso → la posizione parte da sola (effetto sopra)
                       e qui non si vede nulla. Se manca, spieghiamo prima di far
                       comparire il dialog: chi se lo trova addosso senza contesto
                       tocca "Blocca", e il browser se lo ricorda per sempre. */
                    geoPreGranted === true && freshPhoto ? null : (
                      <>
                        <div style={{
                          background: 'rgba(255,106,0,0.08)', border: '1px solid rgba(255,106,0,0.25)',
                          borderRadius: 16, padding: '16px 14px', textAlign: 'center',
                        }}>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--bone)', marginBottom: 6 }}>
                            {freshPhoto
                              ? text("Prendiamo la posizione dello spot dal tuo telefono", "Use your phone to locate the spot")
                              : photoPlace ? text("Dove si trova lo spot?", "Where is the spot?")
                              : text("La foto non contiene la posizione", "The photo has no location")}
                          </div>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--gray-400)', lineHeight: 1.6 }}>
                            {freshPhoto
                              ? <>{text("Tocca", "Tap")} <strong style={{ color: 'var(--add-accent)' }}>{text("\"Consenti\"", "\"Allow\"")}</strong> {text("quando appare la richiesta: serve solo per piazzare il pin, non ti tracciamo.", "when prompted. This only places the spot pin. We do not track you.")}</>
                              : text("Se sei lì adesso usa il telefono, altrimenti cerca l'indirizzo e sposta il pin.", "If you are there now, use your phone. Otherwise find the address and move the pin.")}
                          </div>
                        </div>
                        {photoPlace && (
                          <button onClick={() => { setPlace({ ...photoPlace, source: 'photo' }); void fetchCity(photoPlace.lat, photoPlace.lon); }} className="btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                            {text("Usa la posizione della foto", "Use the photo location")}
                          </button>
                        )}
                        {!freshPhoto && (
                          <button onClick={chooseCoords} className={photoPlace ? 'btn-secondary' : 'btn-primary'} style={{ width: '100%', justifyContent: 'center' }}>
                            {text("Cerca l'indirizzo", "Find the address")}
                          </button>
                        )}
                        <button onClick={() => getGPS()} className={freshPhoto && !photoPlace ? 'btn-primary' : 'btn-secondary'} style={{ width: '100%', justifyContent: 'center' }}>
                          {freshPhoto ? text("Usa la mia posizione", "Use my location") : text("Sono allo spot: usa la mia posizione", "I am at the spot: use my location")}
                        </button>
                      </>
                    )
                  )}
                  {gpsState === 'loading' && (
                    <div style={{ textAlign: 'center', padding: '24px 0', fontFamily: 'var(--font-mono)', color: 'var(--add-accent)', fontSize: 14 }}>
                      {text("Rilevamento GPS in corso...", "Finding your location...")}
                    </div>
                  )}
                  {gpsState === 'denied' && (
                    <>
                      <div style={{
                        background: 'rgba(255,80,50,0.08)', border: '1px solid rgba(255,80,50,0.25)',
                        borderRadius: 14, padding: '12px 14px',
                        fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--add-bad)', lineHeight: 1.7,
                      }}>
                        <div style={{ marginBottom: 6 }}>{text("Permesso posizione bloccato.", "Location permission is blocked.")}</div>
                        <div style={{ color: 'var(--gray-300)', fontSize: 14 }}>
                          <strong style={{ color: 'var(--bone)' }}>iPhone/Safari:</strong><br />
                          {text("Impostazioni → Privacy → Servizi di localizzazione → Safari →", "Settings → Privacy → Location Services → Safari →")} <em>{text("Mentre si usa l'app", "While Using the App")}</em>
                        </div>
                        <div style={{ color: 'var(--gray-300)', fontSize: 14, marginTop: 6 }}>
                          <strong style={{ color: 'var(--bone)' }}>Android/Chrome:</strong><br />
                          {text("Tocca il lucchetto nella barra URL → Autorizzazioni → Posizione → Consenti", "Tap the site controls in the address bar → Permissions → Location → Allow")}
                        </div>
                      </div>
                      <button onClick={() => { setGpsState('idle'); getGPS(); }} className="btn-secondary" style={{ justifyContent: 'center' }}>
                        {text("Riprova GPS", "Retry GPS")}
                      </button>
                      <button onClick={() => { chooseCoords(); }} className="btn-secondary" style={{ justifyContent: 'center' }}>
                        {text("Cerca l'indirizzo", "Find the address")}
                      </button>
                    </>
                  )}
                  {gpsState === 'timeout' && (
                    <>
                      <ErrBox msg={text("GPS troppo lento. Spostati all'aperto o in un posto con segnale migliore e riprova.", "GPS is taking too long. Move outdoors or somewhere with a better signal and try again.")} />
                      <button onClick={() => { getGPS(); }} className="btn-secondary" style={{ justifyContent: 'center' }}>
                        {text("Riprova GPS", "Retry GPS")}
                      </button>
                      <button onClick={() => { chooseCoords(); }} className="btn-secondary" style={{ justifyContent: 'center' }}>
                        {text("Cerca l'indirizzo", "Find the address")}
                      </button>
                    </>
                  )}
                  {gpsState === 'error' && (
                    <>
                      <ErrBox msg={text("GPS non disponibile su questo dispositivo. Cerca l'indirizzo.", "GPS is unavailable on this device. Find the address instead.")} />
                      <button onClick={() => { chooseCoords(); }} className="btn-secondary" style={{ justifyContent: 'center' }}>
                        {text("Cerca l'indirizzo", "Find the address")}
                      </button>
                    </>
                  )}
                  {/* Via di fuga per chi NON è sullo spot — piccola, sotto tutto. */}
                  {(gpsState === 'loading' || (gpsState === 'idle' && freshPhoto)) && (
                    <button onClick={() => { chooseCoords(); }} style={backLink}>
                      {text("Non sono nello spot: cerca l'indirizzo →", "I am not at the spot: find the address →")}
                    </button>
                  )}
                </div>
              )}

              {/* ── Coordinate / Google Maps ── */}
              {locMode === 'coords' && !hasCoords && (
                <div style={{ display: 'grid', gap: 12 }}>
                  <div>
                    <label htmlFor="add-coordinates" style={lbl}>{text("Indirizzo, link Google Maps o coordinate", "Address, Google Maps link or coordinates")}</label>
                    <textarea id="add-coordinates"
                      style={{ ...inp, resize: 'none', fontSize: 16, lineHeight: 1.5 }}
                      rows={5}
                      value={coordInput}
                      onChange={e => { setCoordInput(e.target.value); setCoordError(null); }}
                      placeholder={text("Piazza Bra, Verona\noppure\nhttps://maps.google.com/?q=...\noppure\n45.4384, 10.9916", "Piazza Bra, Verona\nor\nhttps://maps.google.com/?q=...\nor\n45.4384, 10.9916")}
                      autoFocus
                    />
                    {coordError && <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--add-bad)', marginTop: 4 }}>{coordError}</div>}
                  </div>
                  <button
                    onClick={handleConfirmCoords}
                    disabled={!coordInput.trim() || searching}
                    className="btn-primary"
                    style={{ width: '100%', justifyContent: 'center', opacity: !coordInput.trim() || searching ? 0.4 : 1 }}
                  >
                    {searching ? text("Cerco…", "Searching…") : text("Trova sulla mappa", "Find on the map")}
                  </button>
                  <button onClick={() => { ++gpsRequest.current; setLocMode('gps'); setCoordInput(''); setCoordError(null); }} style={backLink}>
                    {text("← Sono nello spot, usa il GPS", "← I am at the spot, use GPS")}
                  </button>
                </div>
              )}

              {/* Posizione confermata → check duplicati → avanti */}
              {hasCoords && (
                <div style={{ display: 'grid', gap: 12 }}>
                  {placeSource === 'photo' && photoPlace?.spread && (
                    <div role="status"><ErrBox msg={text("Le foto sono state scattate in posti diversi. Controlla bene il pin.", "The photos were taken in different places. Check the pin carefully.")} /></div>
                  )}
                  {/* Il GPS a volte prende un punto sbagliato (casa, lavoro, una cella lontana).
                     Mappa e Street View fanno vedere subito se il pin e' davvero sullo spot;
                     se no, si trascina il pin o si tocca il punto giusto. */}
                  <LocationMapPicker
                    lat={lat}
                    lon={lon}
                    height={220}
                    onPick={(pLat, pLon) => {
                      if (Math.abs(pLat - (lat ?? 0)) < 1e-7 && Math.abs(pLon - (lon ?? 0)) < 1e-7) return;
                      setPlace({ lat: pLat, lon: pLon, source: 'manual' }); fetchCity(pLat, pLon);
                    }}
                  />
                  <div role="status" className="cm-add-place" data-ok={placeSource !== 'address'}>
                    <strong>
                      {placeSource === 'photo' ? text("Posizione presa dalla foto", "Location from the photo")
                        : placeSource === 'gps' ? text("Posizione presa dal telefono", "Location from your phone")
                        : placeSource === 'address' ? text("Indirizzo trovato", "Address found")
                        : text("Posizione scelta da te", "Location chosen by you")}
                    </strong>
                    <span>{lat!.toFixed(5)}, {lon!.toFixed(5)}</span>
                    <p>
                      {placeSource === 'address'
                        ? text("Siamo in zona. Ora trascina il pin sullo spot, o tocca il punto giusto.", "You are in the area. Now drag the pin onto the spot, or tap the right place.")
                        : text("Il pin è sullo spot? Se no, trascinalo o tocca il punto giusto.", "Is the pin on the spot? If not, drag it or tap the right place.")}
                    </p>
                  </div>

                  {/* Vie di fuga, anche a posizione già presa: chi non è sullo spot
                     deve poter cambiare punto senza tornare indietro. */}
                  <div className="cm-add-chips cm-add-chips-place">
                    <button type="button" onClick={() => { setPlace(null); setCoordInput(''); setCoordError(null); setLocMode('gps'); getGPS(); }}>
                      {placeSource === 'gps' ? text("Rileva di nuovo", "Locate again") : text("Usa il GPS", "Use GPS")}
                    </button>
                    <button type="button" onClick={() => { setPlace(null); setCoordInput(''); setCoordError(null); chooseCoords(); }}>
                      {placeSource === 'address' ? text("Altro indirizzo", "Other address") : text("Cerca l'indirizzo", "Find the address")}
                    </button>
                    <a href={streetViewUrl(lat!, lon!)} target="_blank" rel="noopener noreferrer">Street View ↗</a>
                  </div>

                  {/* ── NEARBY SPOTS — duplicate detection ── */}
                  {nearbyError && <p role="status">{text("Verifica spot vicini non disponibile. Controlla la mappa prima di inviare.", "Nearby spot check is unavailable. Check the map before submitting.")}</p>}
                  {nearbyLoading && (
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--gray-400)', textAlign: 'center', padding: '8px 0' }}>
                      {text("Controllo spot vicini...", "Checking nearby spots...")}
                    </div>
                  )}

                  {!nearbyLoading && nearbySpots.length > 0 && !nearbyDismissed && placeSource !== 'address' && (
                    <div style={{
                      background: 'rgba(255,106,0,0.06)',
                      border: '1px solid rgba(255,106,0,0.3)',
                      borderRadius: 16, overflow: 'hidden',
                    }}>
                      <div style={{ padding: '12px 14px', borderBottom: '1px solid rgba(255,106,0,0.15)' }}>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--add-accent)', marginBottom: 4 }}>
                          {text(`Spot vicini trovati (${nearbySpots.length})`, `Nearby spots found (${nearbySpots.length})`)}
                        </div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--gray-400)', lineHeight: 1.5 }}>
                          {text("Ci sono già spot entro 150m. Il tuo è uno di questi o un ostacolo diverso?", "There are already spots within 150 m. Is yours one of these, or a different obstacle?")}
                        </div>
                      </div>

                      <div style={{ maxHeight: 240, overflowY: 'auto' }}>
                        {nearbySpots.map(ns => {
                          const tipo = TIPI_SPOT[ns.type];
                          const cover = ns.spot_photos?.sort((a, b) => a.position - b.position)?.[0]?.url;
                          return (
                            <div key={ns.id} style={{
                              display: 'flex', gap: 10, padding: '10px 14px',
                              borderBottom: '1px solid rgba(20,18,15,0.1)',
                              alignItems: 'center',
                            }}>
                              {/* Thumbnail */}
                              <div style={{
                                width: 48, height: 48, borderRadius: 10, overflow: 'hidden',
                                background: 'var(--gray-800)', flexShrink: 0,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                              }}>
                                {cover
                                  ? <img src={miniatura(cover, 120)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                  : <MapIcon name={ns.type} size={20} />
                                }
                              </div>
                              {/* Info */}
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--bone)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {ns.name}
                                </div>
                                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--gray-400)' }}>
                                  {tipo.label} · {ns.distance}m · {ns.city ?? ''}
                                </div>
                              </div>
                              {/* "È questo" → redirect to spot page */}
                              <a
                                href={`/map/spot/${ns.slug}`}
                                onClick={e => e.stopPropagation()}
                                style={{
                                  fontFamily: 'var(--font-mono)', fontSize: 14,
                                  color: 'var(--add-accent)', textDecoration: 'none',
                                  border: '1px solid rgba(20,18,15,0.18)', background: 'rgba(255,255,255,0.7)',
                                  borderRadius: 22, minHeight: 44, padding: '0 14px', display: 'inline-flex', alignItems: 'center',
                                  whiteSpace: 'nowrap', flexShrink: 0,
                                }}
                              >
                                {text("È questo", "This is it")}
                              </a>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                </div>
              )}
              <div className="cm-add-actions">
                <button type="button" onClick={() => setStep('foto')} className="btn-secondary cm-add-back" aria-label={text("Indietro: foto", "Back: photos")}>{BACK}</button>
                {hasCoords && !nearbyLoading && (nearbySpots.length > 0 && !nearbyDismissed && placeSource !== 'address' ? (
                  <button type="button" onClick={() => { setNearbyDismissed(true); setStep('dettagli'); }} className="btn-primary">
                    {text("È un altro spot, avanti", "It is a different spot, next")}
                  </button>
                ) : (
                  <button type="button" onClick={() => setStep('dettagli')} disabled={placeSource === 'address'} className="btn-primary">
                    {placeSource === 'address' ? text("Prima sposta il pin", "Move the pin first") : text("Giusto, avanti", "That's right, next")}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ══ STEP 1 — FOTO ══ */}
          {!isLoading && !needsAuth && step === 'foto' && (
            <div style={{ display: 'grid', gap: 20 }}>
              {/* Badge utente */}
              {user && (
              <p className="cm-add-user">{text('Lo aggiungi come', 'Adding as')} <strong>@{user.username}</strong></p>
              )}
              {photos.length === 0 && <p className="cm-add-lead">
                {text("Basta una foto dello spot. Se contiene la posizione, il pin lo mettiamo noi e tu lo confermi.", "One photo of the spot is enough. If it contains a location, we place the pin and you confirm it.")}
              </p>}
              <PhotoUpload photos={photos} onChange={handlePhotosChange} />
              {uploadError && <div role="status"><ErrBox msg={uploadError} /><button type="button" className="btn-secondary" onClick={() => handlePhotosChange(photos)}>{text("Riprova caricamento foto", "Retry photo upload")}</button></div>}
              {preUploadedUrls.length > 0 && !uploading && (
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--add-ok)', textAlign: 'center' }}>
                  {text(`${preUploadedUrls.length} foto pronte`, `${preUploadedUrls.length} photos ready`)}
                </div>
              )}
              {draft}
              {photos.length > 0 && <div className="cm-add-actions">
                <button type="button" onClick={() => setStep('posizione')} className="btn-primary">
                  {text("Avanti: posizione", "Next: location")}
                </button>
              </div>}
            </div>
          )}

          {/* ══ STEP 3 — DETTAGLI ══ */}
          {!isLoading && !needsAuth && step === 'dettagli' && (
            <div style={{ display: 'grid', gap: 18 }}>
              <div>
                <label htmlFor="add-field-5" style={lbl}>{text("Nome spot *", "Spot name *")}</label>
                <input id="add-field-5" type="text" style={inp} value={name} onChange={e => setName(e.target.value)}
                  placeholder={text("es. \"Gradoni Piazza Bra\"", "e.g. \"Piazza Bra steps\"")} maxLength={100} />
              </div>
              <div>
                <label style={lbl}>{text("Tipo *", "Type *")}</label>
                <div className="cm-add-chips">
                  {TIPI_SPOT_SELEZIONABILI.map(([t, info]) => (
                    <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)}><MapIcon name={t} size={18} />{info.label}</button>
                  ))}
                </div>
              </div>
              <div>
                <label style={lbl}>{text("Cosa c'è (opzionale)", "Obstacles (optional)")}</label>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--gray-400)', marginBottom: 10 }}>
                  {text("Scegline quanti vuoi. Serve a chi cerca un rail o un bank.", "Select all that apply. This helps riders looking for a rail or a bank.")}
                </div>
                <div className="cm-add-chips">
                  {(Object.entries(OSTACOLI) as [Ostacolo, typeof OSTACOLI[Ostacolo]][]).map(([o, info]) => (
                    <button
                      key={o} type="button" aria-pressed={ostacoli.includes(o)}
                      onClick={() => setOstacoli(prev =>
                        prev.includes(o) ? prev.filter(x => x !== o) : prev.length >= 8 ? prev : [...prev, o]
                      )}
                    >
                      {text(info.label, o === 'stairs' ? 'Stairs' : o === 'curb' ? 'Curb' : info.label)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="add-field-6" style={lbl}>{text("Descrizione (opzionale)", "Description (optional)")}</label>
                <textarea id="add-field-6" style={{ ...inp, resize: 'vertical' }} rows={2}
                  value={description} onChange={e => setDescription(e.target.value)}
                  placeholder={text("Es. \"Gradoni in marmo, fondo buono. Presente anche un ledge.\"", "e.g. \"Marble steps, good ground. There is also a ledge.\"")}
                  maxLength={500} />
              </div>
              <div>
                <label htmlFor="add-field-7" style={lbl}>{text("Note accesso (opzionale)", "Access notes (optional)")}</label>
                <input id="add-field-7" type="text" style={inp} value={notes} onChange={e => setNotes(e.target.value)}
                  placeholder={text("Es. \"Security alle 18\" / \"Sempre libero\"", "e.g. \"Security after 6 pm\" / \"Always open\"")} maxLength={200} />
              </div>

              <div>
                <label style={lbl}>{text("Livello difficoltà (opzionale)", "Difficulty (optional)")}</label>
                <div className="cm-add-chips cm-add-chips-fill">
                  {DIFFICOLTA.map(d => (
                    <button key={d.value} type="button" aria-pressed={difficulty === d.value}
                      onClick={() => setDifficulty(difficulty === d.value ? '' : d.value)}>{d.label}</button>
                  ))}
                </div>
              </div>

              {uploadError && <div role="status"><ErrBox msg={uploadError} /><button type="button" className="btn-secondary" disabled={submitting} onClick={() => handlePhotosChange(photos)}>{text("Riprova caricamento foto", "Retry photo upload")}</button></div>}
              {error && <ErrBox msg={error} />}
              {geoFailed && lat != null && lon != null && (
                <div role="status">
                  <ErrBox msg={text("Non sono riuscito a trovare la città dello spot. Puoi inviarlo lo stesso, ma riprova: con la città finisce nella pagina giusta.", "Couldn't find the spot's city. You can still send it, but try again so it lands on the right city page.")} />
                  <button type="button" className="btn-secondary" disabled={submitting} onClick={() => fetchCity(lat, lon)}>{text("Riprova a trovare la città", "Retry finding the city")}</button>
                </div>
              )}

              <div>
                <p style={{ fontSize: 14, color: 'var(--gray-400)', lineHeight: 1.5, margin: 0 }}>
                  {text("Inviando, il tuo @username, le foto e le coordinate GPS saranno visibili sulla mappa dopo approvazione. La tua email resta privata. Le foto non devono contenere volti o targhe.", "After approval, your @username, photos and GPS coordinates will appear on the map. Your email stays private. Photos must not contain faces or licence plates.")}
                </p>
              </div>

              <div className="cm-add-actions">
                <button type="button" onClick={() => { setStep('posizione'); setError(null); }} className="btn-secondary cm-add-back" aria-label={text("Indietro: posizione", "Back: location")}>{BACK}</button>
                <button type="button" onClick={handleSubmit} disabled={!name.trim() || !type || submitting} className="btn-primary">
                  {submitting ? text("Invio...", "Sending...") : text("Invia spot", "Submit spot")}
                </button>
              </div>
            </div>
          )}

          {/* ══ SUCCESSO ══ */}
          {step === 'successo' && (
            <div style={{ textAlign: 'center', padding: '20px 0 30px' }}>
              <h3 style={{ font: 'var(--type-sheet)', color: 'var(--bone)', marginBottom: 10 }}>{text("Spot inviato", "Spot submitted")}</h3>
              <p style={{ color: 'var(--bone)', lineHeight: 1.6, marginBottom: 12 }}>
                {text("Grazie", "Thanks")} <strong style={{ color: 'var(--add-accent)' }}>@{user?.username}</strong>!
              </p>
              <div style={{ background: 'rgba(255,106,0,0.08)', border: '1px solid rgba(255,106,0,0.25)', borderRadius: 16, padding: '14px 16px', marginBottom: 24, textAlign: 'left' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--add-accent)', marginBottom: 6 }}>{text("In revisione", "Awaiting review")}</div>
                <p style={{ color: 'var(--bone)', fontSize: 14, lineHeight: 1.5, margin: 0 }}>
                  {text("Lo spot apparirà sulla mappa entro 24-48 ore, dopo la mia revisione manuale.", "The spot will appear on the map within 24–48 hours, after my manual review.")}
                </p>
              </div>
              <button onClick={handleClose} className="btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                {text("Torna alla mappa", "Back to the map")}
              </button>
            </div>
          )}

        </div>
      </div>
    </>
  );
}


const backLink: React.CSSProperties = {
  background: 'none', border: 'none', color: 'var(--gray-400)',
  fontFamily: 'var(--font-mono)', fontSize: 14, cursor: 'pointer',
  minHeight: 44, padding: 0, textAlign: 'left' as const,
};

function ErrBox({ msg }: { msg: string }) {
  return (
    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--add-bad)', background: 'rgba(255,50,50,0.08)', border: '1px solid rgba(255,50,50,0.2)', borderRadius: 14, padding: '10px 14px' }}>
      {msg}
    </div>
  );
}
