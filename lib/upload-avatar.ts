import { compressImage } from './compress-image';

/**
 * Carica la foto profilo e la salva. Lancia un Error col messaggio da mostrare:
 * prima foto troppo pesanti e salvataggi falliti finivano nel silenzio.
 */
export async function uploadAvatar(original: File, token: string): Promise<string> {
  const file = await compressImage(original, 1024);
  if (file.size > 4 * 1024 * 1024) throw new Error('Foto troppo pesante o in un formato non leggibile. Prova con un JPEG.');

  const form = new FormData();
  form.append('file', file);
  form.append('access_token', token);
  form.append('purpose', 'general');
  const uploaded = await (await fetch('/api/upload-image', { method: 'POST', body: form })).json().catch(() => null);
  if (!uploaded?.ok || !uploaded.url) throw new Error(uploaded?.error ?? 'Caricamento non riuscito. Riprova.');

  const saved = await (await fetch('/api/profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ avatar_url: uploaded.url }),
  })).json().catch(() => null);
  if (!saved?.ok) throw new Error(saved?.error ?? 'Foto caricata ma non salvata nel profilo. Riprova.');
  return uploaded.url;
}
