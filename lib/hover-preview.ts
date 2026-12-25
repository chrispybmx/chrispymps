import type { SpotMapPin } from './types';
import { miniatura } from './immagini';
import { loadMapSpotPhotos } from './map-spots';

type Cover = Pick<SpotMapPin, 'cover_url' | 'photo_urls'>;
const covers = new Map<string, Promise<Cover | null>>();

/** Copertina di uno spot, chiesta una volta sola. Un errore non resta in memoria. */
function cover(ids: string[]): Promise<(Cover | null)[]> {
  const missing = ids.filter(id => !covers.has(id));
  if (missing.length) {
    const request = loadMapSpotPhotos(missing, AbortSignal.timeout(10000));
    for (const id of missing) {
      covers.set(id, request.then(rows => rows.find(row => row.id === id) ?? null)
        .catch(() => { covers.delete(id); return null; }));
    }
  }
  return Promise.all(ids.map(id => covers.get(id)!));
}

export const PREVIEW_PHOTOS = 3;

/** Scheda che compare col mouse sopra un pin o un gruppo. Solo nodi DOM e
 *  textContent: i nomi li scrivono i rider, niente HTML da stringa. */
export function hoverPreview(spots: SpotMapPin[], title: string, meta: string) {
  const root = document.createElement('div');
  root.className = 'cm-hover';
  const photos = document.createElement('div');
  photos.className = 'cm-hover-photos';
  const shown = spots.slice(0, PREVIEW_PHOTOS);
  const slots = shown.map(() => photos.appendChild(document.createElement('span')));
  const name = document.createElement('strong');
  name.textContent = title;
  const line = document.createElement('span');
  line.className = 'cm-hover-meta';
  line.textContent = meta;
  root.append(photos, name, line);

  let started = false;
  const load = async () => {
    if (started) return;
    started = true;
    const rows = await cover(shown.map(spot => spot.id));
    let found = 0;
    rows.forEach((row, i) => {
      const url = miniatura(row?.cover_url || row?.photo_urls?.[0], spots.length > 1 ? 240 : 480);
      if (!url) { slots[i].remove(); return; }
      found++;
      const img = document.createElement('img');
      img.alt = '';
      img.onerror = () => { slots[i].remove(); if (!photos.childElementCount) photos.remove(); };
      img.src = url;
      slots[i].append(img);
    });
    if (!found) photos.remove();
  };
  return { root, load };
}
