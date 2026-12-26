import { describe, expect, it } from 'vitest';
import { GROUP_REACH_PX, groupSpots } from '@/lib/cluster-spots';
import type { SpotMapPin } from '@/lib/types';

const spot = (id: string, lat: number, lon: number, city = 'Terni') => ({ id, lat, lon, city, type: 'street', condition: 'alive', name: id, slug: id }) as unknown as SpotMapPin;
const terni = [spot('a', 42.56, 12.64), spot('b', 42.565, 12.645), spot('c', 42.561, 12.641)];
const roma = spot('r', 41.9, 12.5, 'Roma');
const project = (lat: number, lon: number, zoom: number) => {
  const scale = 256 * 2 ** zoom, sin = Math.sin(lat * Math.PI / 180);
  return [(lon + 180) / 360 * scale, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale];
};

describe('gruppi di spot', () => {
  it('il segno sta su uno spot vero, mai nel vuoto', () => {
    for (const zoom of [4, 6, 9, 12]) for (const g of groupSpots([...terni, roma], zoom)) {
      expect(g.spots.some(s => s.lat === g.lat && s.lon === g.lon)).toBe(true);
    }
  });
  it('città lontane sullo schermo restano separate', () => {
    expect(groupSpots([...terni, roma], 8).map(g => [g.city, g.count])).toEqual([['Terni', 3], ['Roma', 1]]);
  });
  it('un gruppo di città diverse non prende il nome di una sola', () => {
    expect(groupSpots([...terni, roma], 4)).toMatchObject([{ count: 4, city: null }]);
  });
  it('nessuno spot perso o doppio, e due segni non si coprono mai', () => {
    const many = Array.from({ length: 400 }, (_, i) => spot(`s${i}`, 37 + (i * 7919 % 900) / 100, 8 + (i * 104729 % 900) / 100));
    for (const zoom of [5, 7, 9]) {
      const groups = groupSpots(many, zoom);
      expect(new Set(groups.flatMap(g => g.spots.map(s => s.id))).size).toBe(400);
      expect(groups.reduce((n, g) => n + g.count, 0)).toBe(400);
      const at = groups.map(g => project(g.lat, g.lon, zoom));
      at.forEach((a, i) => at.slice(i + 1).forEach(b => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(GROUP_REACH_PX - 0.001)));
    }
  });
  it('ingrandendo il gruppo si apre', () => {
    expect(groupSpots(terni, 6)).toHaveLength(1);
    expect(groupSpots(terni, 16)).toHaveLength(3);
    expect(groupSpots([], 6)).toEqual([]);
  });
  it("l'ordine dell'elenco non cambia i gruppi", () => {
    const shape = (list: SpotMapPin[]) => groupSpots(list, 9).map(g => [g.lat, g.count]).sort();
    expect(shape([...terni, roma])).toEqual(shape([roma, ...terni].reverse()));
  });
});
