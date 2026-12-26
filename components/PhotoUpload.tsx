'use client';

import { useLanguage } from '@/components/LanguageProvider';

import { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import MapIcon from './MapIcon';
import { APP_CONFIG } from '@/lib/constants';
import { compressImage } from '@/lib/compress-image';
import { readPhotoMeta, rememberPhotoMeta } from '@/lib/photo-meta';

interface PhotoUploadProps {
  photos:     File[];
  onChange:   (photos: File[]) => void;
  maxPhotos?: number;
}

const MAX_SIZE_MB = 5;
const ACCEPTED    = 'image/*'; // let iOS convert HEIC→JPEG automatically

export default function PhotoUpload({ photos, onChange, maxPhotos = APP_CONFIG.maxPhotos }: PhotoUploadProps) {
  const { text } = useLanguage();
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef  = useRef<HTMLInputElement>(null);
  const [error,    setError]    = useState<string | null>(null);
  const [processing, setProcessing] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // BUG-FIX: cache degli object URL per evitare memory leak.
  // URL.createObjectURL inline nel JSX crea un nuovo blob URL ad ogni render
  // e quei blob non vengono mai revocati. Con questo ref li creiamo una volta
  // sola per File e li revochiamo quando la foto viene rimossa.
  const objectUrlsRef = useRef<Map<File, string>>(new Map());

  const getObjectUrl = useCallback((file: File): string => {
    if (!objectUrlsRef.current.has(file)) {
      objectUrlsRef.current.set(file, URL.createObjectURL(file));
    }
    return objectUrlsRef.current.get(file)!;
  }, []);

  /* Lettura EXIF e compressione sono asincrone: chi aggiunge o toglie una foto
     nel frattempo deve partire dalla lista di adesso, non da quella di prima. */
  const latestPhotos = useRef(photos);
  useEffect(() => { latestPhotos.current = photos; }, [photos]);
  const update = useCallback((next: File[]) => { latestPhotos.current = next; onChange(next); }, [onChange]);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => { urls.forEach(url => URL.revokeObjectURL(url)); urls.clear(); };
  }, []);

  useEffect(() => {
    setIsMobile('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  const addFiles = useCallback(async (files: FileList | File[], fromCamera = false) => {
    setError(null);
    const arr = Array.from(files);
    const valid: File[] = [];
    setProcessing(n => n + 1);
    try {
      for (const f of arr) {
        if (!f.type.startsWith('image/')) {
          setError(text(`Formato non supportato: ${f.name}. Usa una foto.`, `Unsupported format: ${f.name}. Choose a photo.`));
          continue;
        }
        const meta = await readPhotoMeta(f); // prima di comprimere: la compressione cancella i metadati
        const compressed = await compressImage(f);
        rememberPhotoMeta(compressed, fromCamera ? { ...meta, capturedAt: new Date().toISOString() } : meta);
        if (compressed.size > MAX_SIZE_MB * 1024 * 1024) {
          setError(text(`${f.name} supera ${MAX_SIZE_MB}MB anche dopo compressione.`, `${f.name} is still larger than ${MAX_SIZE_MB} MB after compression.`));
          continue;
        }
        valid.push(compressed);
      }
    } finally { setProcessing(n => n - 1); }
    if (valid.length) update([...latestPhotos.current, ...valid].slice(0, maxPhotos));
  }, [update, maxPhotos, text]);

  const removePhoto = useCallback((idx: number) => {
    const removed = photos[idx];
    if (removed) {
      const url = objectUrlsRef.current.get(removed);
      if (url) {
        URL.revokeObjectURL(url);
        objectUrlsRef.current.delete(removed);
      }
    }
    update(latestPhotos.current.filter(photo => photo !== removed));
  }, [photos, update]);

  const onDragOver  = (e: React.DragEvent) => { e.preventDefault(); setDragging(true); };
  const onDragLeave = () => setDragging(false);
  const onDrop      = (e: React.DragEvent) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); };

  const remaining = maxPhotos - photos.length;

  return (
    <div>
      {/* Preview foto selezionate */}
      {photos.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {photos.map((file, idx) => (
            <div key={idx} style={{
              position: 'relative', width: 96, height: 96, borderRadius: 14, overflow: 'hidden',
              border: idx === 0 ? '2px solid var(--orange)' : '1px solid var(--gray-600)',
            }}>
              <img src={getObjectUrl(file)} alt={text(`Foto ${idx + 1}`, `Photo ${idx + 1}`)}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              {idx === 0 && (
                <div style={{
                  position: 'absolute', bottom: 0, left: 0, right: 0,
                  background: 'rgba(255,106,0,0.85)', fontFamily: 'var(--font-mono)',
                  fontSize: 12, textAlign: 'center', color: '#000', padding: '2px 0',
                }}>{text('Copertina', 'Cover')}</div>
              )}
              <button type="button" onClick={() => removePhoto(idx)} style={{
                position: 'absolute', top: 0, right: 0, width: 44, height: 44, padding: 6,
                background: 'none', border: 'none', cursor: 'pointer',
                display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-end',
              }} aria-label={text(`Rimuovi foto ${idx + 1}`, `Remove photo ${idx + 1}`)}><span style={{ display: 'grid', placeItems: 'center', width: 26, height: 26, borderRadius: '50%', background: 'rgba(0,0,0,0.7)', color: '#fff' }}><MapIcon name="close" size={16} /></span></button>
            </div>
          ))}
        </div>
      )}

      {/* Slot disponibili */}
      {remaining > 0 && (
        isMobile ? (
          /* ── MOBILE: lo scatto è l'azione, la galleria è la via secondaria ──
             Prima erano due bottoni identici affiancati: nessun default, e
             l'utente doveva scegliere di nuovo. Ma la foto che serve è quella
             dello spot davanti a te — non a caso 26 copertine su 116 erano
             screenshot di Google Maps arrivati dalla galleria. */
          <div style={{ display: 'grid', gap: 10 }}>
            <button
              type="button"
              className="cm-photo-shoot" data-again={photos.length > 0}
              onClick={() => cameraRef.current?.click()}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: 10, padding: '18px 16px',
                background: 'var(--orange)', border: 'none',
                borderRadius: 8, cursor: 'pointer',
                boxShadow: 'none',
                transition: 'transform 0.1s',
                WebkitTapHighlightColor: 'transparent',
              }}
              onTouchStart={e => (e.currentTarget.style.transform = 'scale(0.97)')}
              onTouchEnd={e => (e.currentTarget.style.transform = 'scale(1)')}
            >
              <span style={{ display: 'flex', color: '#000' }}><MapIcon name="photo" size={24} /></span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 15, fontWeight: 600, color: '#000' }}>
                {photos.length > 0 ? text("Scatta un'altra foto", "Take another photo") : text("Scatta la foto", "Take a photo")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="btn-secondary"
              style={{ width: '100%', justifyContent: 'center' }}
            >
              {text("Scegli dalla galleria", "Choose from your gallery")}
            </button>
          </div>
        ) : (
          /* ── DESKTOP: drag & drop zone ── */
          <div
            className="cm-photo-drop"
            onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}
            onClick={() => galleryRef.current?.click()}
            style={{
              border: `2px dashed ${dragging ? 'var(--orange)' : 'var(--gray-600)'}`,
              borderRadius: 4, padding: '20px 16px', textAlign: 'center', cursor: 'pointer',
              background: dragging ? 'rgba(255,106,0,0.05)' : 'var(--gray-800)',
              transition: 'border-color 0.15s, background 0.15s',
            }}
            role="button" tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') galleryRef.current?.click(); }}
          >
            <div style={{ marginBottom: 8, color: 'var(--gray-400)' }}><MapIcon name="photo" size={28} /></div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--bone)' }}>
              {text("Clicca o trascina una foto", "Click or drop a photo here")}
            </div>
            <div style={{ fontSize: 12, color: 'var(--gray-400)', marginTop: 4 }}>
              {photos.length === 0 ? text("Prima foto = cover", "First photo = cover") : text(`${remaining} slot rimasti`, `${remaining} remaining`)}
              {' · '}JPG/PNG/WebP/HEIC · max {MAX_SIZE_MB}MB
            </div>
          </div>
        )
      )}

      {/* Info slot rimasti su mobile (dopo la prima foto) */}
      {isMobile && remaining > 0 && photos.length > 0 && (
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', textAlign: 'center', marginTop: 6 }}>
          {text(`${remaining} slot rimasti · max ${maxPhotos} foto`, `${remaining} remaining · up to ${maxPhotos} photos`)}
        </div>
      )}

      {remaining === 0 && (
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', textAlign: 'center' }}>
          {text(`Massimo ${maxPhotos} foto raggiunto`, `Maximum of ${maxPhotos} photos reached`)}
        </div>
      )}

      {/* Input galleria (senza capture → apre la libreria foto) */}
      <input ref={galleryRef} type="file" accept={ACCEPTED} multiple
        style={{ display: 'none' }}
        onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }}
        aria-hidden="true" />

      {/* Input camera (capture=environment → apre direttamente la fotocamera) */}
      <input ref={cameraRef} type="file" accept={ACCEPTED}
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => { if (e.target.files) addFiles(e.target.files, true); e.target.value = ''; }}
        aria-hidden="true" />

      {processing > 0 && (
        <p role="status" style={{ color: 'var(--gray-400)', fontSize: 14, marginTop: 8 }}>{text("Preparo le foto…", "Preparing photos…")}</p>
      )}

      {error && (
        <p role="alert" style={{ color: 'var(--orange)', fontFamily: 'var(--font-mono)', fontSize: 12, marginTop: 6 }}>
          {error}
        </p>
      )}
    </div>
  );
}
