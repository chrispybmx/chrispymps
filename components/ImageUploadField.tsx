'use client';

import MapIcon from '@/components/MapIcon';
import { useId, useRef, useState } from 'react';
import { compressImage } from '@/lib/compress-image';
import { inputClass } from './SubmitSheet';

interface Props {
  label: string;
  value: string; // URL or empty
  onChange: (url: string) => void;
  accessToken: string;
  purpose: 'event' | 'news' | 'general';
}

/**
 * Image upload field: tap to pick file, uploads to /api/upload-image,
 * shows preview. Also supports pasting a URL directly.
 */
export default function ImageUploadField({ label, value, onChange, accessToken, purpose }: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'upload' | 'url'>(value && value.startsWith('http') ? 'url' : 'upload');
  const inputRef = useRef<HTMLInputElement>(null);

  const id = useId();

  const handleFile = async (original: File) => {
    setUploading(true); setError('');
    try {
      const file = await compressImage(original);
      if (file.size > 4 * 1024 * 1024) { setError('Foto troppo pesante. Prova con un JPEG.'); return; }
      const fd = new FormData();
      fd.append('file', file);
      fd.append('access_token', accessToken);
      fd.append('purpose', purpose);
      const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
      const j = await res.json();
      if (j.ok) { onChange(j.url); }
      else { setError(j.error || 'Errore upload'); }
    } catch { setError('Errore di rete'); }
    finally { setUploading(false); }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <label htmlFor={mode === 'url' ? id : undefined} style={{ fontSize: 15 }}>{label} <span style={{ color: 'var(--gray-400)', fontWeight: 500 }}>(facoltativo)</span></label>
        <button type="button" className="btn-ghost" style={{ color: 'var(--orange)', fontSize: 14 }} onClick={() => setMode(m => m === 'upload' ? 'url' : 'upload')}>
          {mode === 'upload' ? 'Usa un link' : 'Carica un file'}
        </button>
      </div>

      {mode === 'url' ? (
        <input id={id} type="url" className={inputClass} value={value} onChange={e => onChange(e.target.value)} placeholder="https://" />
      ) : value ? (
        <div>
          <img src={value} alt="Anteprima" style={{ width: '100%', maxHeight: 240, objectFit: 'contain', display: 'block', background: 'var(--black)', borderRadius: 4 }} />
          <button type="button" className="btn-ghost" style={{ fontSize: 14 }} onClick={() => onChange('')}>Rimuovi foto</button>
        </div>
      ) : (
        <button type="button" className={inputClass} disabled={uploading} onClick={() => inputRef.current?.click()}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 64, cursor: 'pointer' }}>
          <MapIcon name="photo" size={20} /> {uploading ? 'Caricamento…' : 'Scegli una foto'}
        </button>
      )}

      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} aria-label={label}
        onChange={e => { const f = e.target.files?.[0]; if (f) void handleFile(f); e.target.value = ''; }} />
      {error && <p role="alert" style={{ margin: '6px 0 0', color: '#ff8d7a', fontSize: 14 }}>{error}</p>}
    </div>
  );
}
