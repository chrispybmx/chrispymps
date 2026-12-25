/* ── Estrai coordinate da URL Google Maps, Apple Maps, DMS iPhone o stringa "lat, lon" ── */
export function parseCoordInput(raw: string): { lat: number; lon: number } | null {
  // Rimuovi parentesi, virgolette e spazi extra — gestisce "(lat, lon)", "[lat, lon]" ecc.
  const s = raw.trim().replace(/^[\s([\]"']+|[\s)\]"']+$/g, '').trim();

  // Google Maps URL con @lat,lon
  const m1 = s.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
  if (m1) return { lat: parseFloat(m1[1]), lon: parseFloat(m1[2]) };

  // ?q=lat,lon (solo numeri)
  const m2 = s.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (m2) return { lat: parseFloat(m2[1]), lon: parseFloat(m2[2]) };

  // ?ll=lat,lon or ?coordinate=lat,lon (Apple Maps)
  const m3 = s.match(/[?&](?:ll|coordinate)=(-?\d+\.?\d*),(-?\d+\.?\d*)/);
  if (m3) return { lat: parseFloat(m3[1]), lon: parseFloat(m3[2]) };

  // DMS iPhone: 45°27'35.2"N 11°00'42.1"E  oppure  45°27'35"N, 11°0'42"E
  const dms = parseDMS(s);
  if (dms) return dms;

  // iPhone decimal con virgola italiana: "46,66343° N, 11,15918° E"
  const mIT = s.match(/(\d+[,.]?\d*)\s*°?\s*([NSns])\s*[,;\s]+\s*(\d+[,.]?\d*)\s*°?\s*([EWew])/);
  if (mIT) {
    let lat = parseFloat(mIT[1].replace(',', '.'));
    let lon = parseFloat(mIT[3].replace(',', '.'));
    if (mIT[2].toUpperCase() === 'S') lat = -lat;
    if (mIT[4].toUpperCase() === 'W') lon = -lon;
    if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) return { lat, lon };
  }

  // "45.4384,10.9916" senza spazio: la normalizzazione qui sotto leggerebbe
  // la virgola fra i due numeri come decimale italiana e scarterebbe tutto.
  const plain = s.match(/^(-?\d{1,3}\.\d+)\s*[,;]\s*(-?\d{1,3}\.\d+)$/);
  if (plain) return { lat: parseFloat(plain[1]), lon: parseFloat(plain[2]) };

  // "lat, lon" | "lat lon" | "lat;lon" — anche con virgola italiana (46,66 11,15)
  // Normalizza virgole italiane se ci sono lettere o doppia virgola
  const normalized = s.replace(/(\d),(\d)/g, '$1.$2');
  const m4 = normalized.match(/^(-?\d+\.?\d*)[,;\s]+(-?\d+\.?\d*)$/);
  if (m4) return { lat: parseFloat(m4[1]), lon: parseFloat(m4[2]) };

  return null;
}

/* ── Parse coordinate in formato DMS (gradi minuti secondi) ── */
function parseDMS(input: string): { lat: number; lon: number } | null {
  // Match pattern: 45°27'35.2"N 11°00'42.1"E (with various separators)
  const re = /(\d+)[°]\s*(\d+)[''′]\s*(\d+(?:\.\d+)?)[""″]?\s*([NSns])\s*[,;\s]+\s*(\d+)[°]\s*(\d+)[''′]\s*(\d+(?:\.\d+)?)[""″]?\s*([EWew])/;
  const m = input.match(re);
  if (!m) return null;

  let lat = parseInt(m[1]) + parseInt(m[2]) / 60 + parseFloat(m[3]) / 3600;
  let lon = parseInt(m[5]) + parseInt(m[6]) / 60 + parseFloat(m[7]) / 3600;

  if (m[4].toUpperCase() === 'S') lat = -lat;
  if (m[8].toUpperCase() === 'W') lon = -lon;

  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  return { lat, lon };
}
