/** Vero solo per un file caricato da QUESTO utente con /api/upload-image. Un link
 *  esterno in copertina farebbe sapere a un altro sito chi visita la pagina. */
export function isOwnUpload(url: string, folder: 'events' | 'news', userId: string): boolean {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return false;
  const prefix = `${base}/storage/v1/object/public/spot-photos/${folder}/${userId}_`;
  return url.startsWith(prefix) && /^[\w-]+\.\w+$/.test(url.slice(prefix.length));
}
