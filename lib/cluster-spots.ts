import type { SpotMapPin } from './types';

/** Sotto questa distanza sullo schermo due segni si coprirebbero. */
export const GROUP_REACH_PX = 28;

export interface SpotGroup {
  /** Il punto dove sta il segno: sempre uno spot vero, quello col piu' vicini intorno. */
  lat: number;
  lon: number;
  city: string | null;
  count: number;
  spots: SpotMapPin[];
}

/** Unisce solo gli spot che a questo zoom si coprirebbero, partendo da dove
 *  sono piu' fitti. Tutti gli altri restano puntini al loro posto. */
export function groupSpots(spots: SpotMapPin[], zoom: number, reach = GROUP_REACH_PX): SpotGroup[] {
  const scale = 256 * 2 ** zoom;
  const points = spots.map(spot => {
    const sin = Math.sin(Math.max(-85, Math.min(85, spot.lat)) * Math.PI / 180);
    return { spot, x: (spot.lon + 180) / 360 * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale };
  });

  // Caselle larghe quanto il raggio: per ogni spot si guardano solo le 9 intorno.
  const cells = new Map<string, number[]>();
  const cellOf = (value: number) => Math.floor(value / reach);
  points.forEach((p, i) => {
    const key = `${cellOf(p.x)}_${cellOf(p.y)}`;
    const cell = cells.get(key);
    if (cell) cell.push(i); else cells.set(key, [i]);
  });
  const neighbours = points.map(p => {
    const found: number[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const j of cells.get(`${cellOf(p.x) + dx}_${cellOf(p.y) + dy}`) ?? []) {
        if (Math.hypot(points[j].x - p.x, points[j].y - p.y) < reach) found.push(j);
      }
    }
    return found;
  });

  // A parita' decide l'id: lo stesso elenco da' sempre gli stessi gruppi.
  const order = points.map((_, i) => i).sort((a, b) =>
    neighbours[b].length - neighbours[a].length || (points[a].spot.id < points[b].spot.id ? -1 : 1));
  const taken = new Set<number>();
  const groups: SpotGroup[] = [];
  for (const i of order) {
    if (taken.has(i)) continue;
    const members = neighbours[i].filter(j => !taken.has(j));
    members.forEach(j => taken.add(j));
    const { lat, lon, city } = points[i].spot;
    groups.push({
      lat, lon, count: members.length, spots: members.map(j => points[j].spot),
      city: city && members.every(j => points[j].spot.city === city) ? city : null,
    });
  }
  return groups;
}
