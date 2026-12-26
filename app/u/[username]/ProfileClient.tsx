'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/Toast';
import { uploadAvatar } from '@/lib/upload-avatar';
import { supabaseBrowser } from '@/lib/supabase-browser';
import { miniatura } from '@/lib/immagini';

interface Profile {
  id:               string;
  username:         string;
  bio?:             string | null;
  instagram_handle?: string | null;
  avatar_url?:      string | null;
}

interface Props {
  profile:  Profile;
  joinDate: string;
}

export default function ProfileClient({ profile, joinDate }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [isOwn,    setIsOwn]    = useState(false);
  const [bio]      = useState(profile.bio ?? '');
  const [insta]    = useState(profile.instagram_handle ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [token,    setToken]    = useState<string | null>(null);

  useEffect(() => {
    supabaseBrowser().auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      const t = data.session?.access_token ?? null;
      setToken(t);
      if (u) {
        setIsOwn(u.id === profile.id);
      }
    });
  }, [profile.id]);

  const handleAvatarUpload = async (file: File) => {
    if (!token) return;
    setUploadingAvatar(true);
    try {
      setAvatarUrl(await uploadAvatar(file, token));
      toast('Foto aggiornata', 'success');
    } catch (error) {
      toast(error instanceof Error && !(error instanceof TypeError) ? error.message : 'Errore di rete. Riprova.', 'error');
    } finally { setUploadingAvatar(false); }
  };

  const instaHandle = insta || profile.instagram_handle;

  return (
    <div style={{ padding: '0' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 18 }}>
        {/* Avatar — tap to change if owner */}
        <div style={{ flexShrink: 0 }}>
          <div style={{ width: 72, height: 72, borderRadius: '50%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--gray-700)', color: 'var(--bone)', fontSize: 28, fontWeight: 600, opacity: uploadingAvatar ? 0.5 : 1 }}>
            {avatarUrl ? <img src={miniatura(avatarUrl, 216)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : profile.username[0].toUpperCase()}
          </div>
          {isOwn && (
            <button type="button" disabled={uploadingAvatar} onClick={() => avatarInputRef.current?.click()} aria-label="Cambia foto profilo"
              style={{ width: 72, minHeight: 44, padding: 0, border: 0, background: 'none', color: 'var(--orange)', fontSize: 13, cursor: 'pointer' }}>
              {uploadingAvatar ? 'Carico…' : 'Cambia'}
            </button>
          )}
        </div>
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          style={{ display: 'none' }}
          onChange={e => { const f = e.target.files?.[0]; if (f) handleAvatarUpload(f); e.target.value = ''; }}
        />

        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ font: 'var(--type-sheet)', color: 'var(--bone)', margin: '0 0 4px', overflowWrap: 'anywhere' }}>
            @{profile.username}
          </h1>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', marginBottom: 8 }}>
            Community BMX · dal {joinDate}
          </div>

          {/* Bio */}
          {(profile.bio || bio) && (
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--bone)', margin: '0 0 8px', lineHeight: 1.5 }}>
              {bio || profile.bio}
            </p>
          )}

          {/* Instagram */}
          {instaHandle && (
            <a
              href={`https://instagram.com/${instaHandle.replace('@','')}`}
              target="_blank" rel="noopener noreferrer"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--orange)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              @{instaHandle.replace('@','')}
            </a>
          )}

          {/* Edit button + Preferiti (solo owner) */}
          {isOwn && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              <a
                href={`/u/${profile.username}/modifica`}
                style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', background: 'none', border: '1px solid var(--gray-600)', borderRadius: 4, padding: '4px 10px', cursor: 'pointer', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                Modifica profilo
              </a>
              <a
                href="/preferiti"
                style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: '#ff4d6d', background: 'rgba(255,77,109,0.08)', border: '1px solid rgba(255,77,109,0.4)', borderRadius: 4, padding: '4px 10px', cursor: 'pointer', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                Spot salvati
              </a>
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
