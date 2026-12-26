import { distanceM, type PhotoMeta } from './photo-check';

/* Dove mettere il pin partendo dalle foto. Tutto resta sul telefono: la
   posizione della foto diventa quella dello spot solo se il rider conferma. */

/** Entro questo tempo dallo scatto il rider è ancora davanti allo spot. */
const FRESH_MS = 30 * 60 * 1000;
/** Foto più lontane di così non mostrano lo stesso spot. */
const SPREAD_M = 300;

export interface Place { lat: number; lon: number }

function placeOf(meta: PhotoMeta): Place | null {
  const { lat, lon } = meta;
  if (lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  // Alcune fotocamere scrivono 0,0 quando non hanno segnale.
  if (Math.abs(lat) < 0.001 && Math.abs(lon) < 0.001) return null;
  return { lat, lon };
}

/** La prima foto con una posizione decide; `spread` dice se le altre sono lontane. */
export function placeFromPhotos(metas: PhotoMeta[]): (Place & { spread: boolean }) | null {
  const places = metas.map(placeOf).filter((p): p is Place => p !== null);
  if (!places.length) return null;
  return { ...places[0], spread: places.some(p => distanceM(places[0], p) > SPREAD_M) };
}

/** Vero se almeno una foto è appena stata scattata: il GPS di adesso vale. */
export function justTaken(metas: PhotoMeta[], now = Date.now()): boolean {
  return metas.some(meta => [meta.capturedAt, meta.takenAt].some(value => {
    const age = value ? now - new Date(value).getTime() : NaN;
    return age >= -60_000 && age <= FRESH_MS;
  }));
}
