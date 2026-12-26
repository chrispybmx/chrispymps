import { describe, expect, it } from 'vitest';
import { groupSign, nearestSign, spotSign, TOUCH } from '@/lib/map-pins';

describe('segni sulla mappa', () => {
  it('puntino da lontano, pin da vicino, sempre 44 px da toccare', () => {
    const far = spotSign('street', 'alive', { zoom: 12 }), near = spotSign('street', 'alive', { zoom: 14 });
    expect(far.centered).toBe(true);
    expect(near.centered).toBe(false);
    for (const sign of [far, near, groupSign(5), groupSign(120)]) expect(Math.min(...sign.size)).toBeGreaterThanOrEqual(TOUCH);
  });
  it('spot e gruppi sono sempre arancioni', () => {
    for (const zoom of [6, 14]) expect(spotSign('park', 'alive', { zoom }).html).toContain('fill="#ff6a00"');
    expect(groupSign(12).html).toContain('background:#ff6a00');
  });
  it('lo spot scelto resta identico, solo più grande', () => {
    for (const zoom of [6, 14]) {
      const plain = spotSign('park', 'alive', { zoom }), chosen = spotSign('park', 'alive', { zoom, selected: true });
      expect(chosen.centered).toBe(plain.centered);
      const drawing = (html: string) => html.replace(/ (width|height)="\d+"/g, '');
      expect(drawing(chosen.html)).toBe(drawing(plain.html));
      expect(chosen.rise).toBeGreaterThan(plain.rise);
    }
  });
  it('uno spot non più girabile si riconosce anche senza colore', () => {
    expect(spotSign('rail', 'demolito', { zoom: 12 }).html).toContain('<path');
    expect(spotSign('rail', 'alive', { zoom: 12 }).html).not.toContain('<path');
  });
  it('fra segni sovrapposti vince il più vicino al dito', () => {
    const signs = [{ item: 'a', x: 0, y: 0 }, { item: 'b', x: 15, y: 0 }];
    expect(nearestSign({ x: 3, y: 0 }, signs, 'b')).toBe('a');
    expect(nearestSign({ x: 200, y: 0 }, signs, 'b')).toBe('b');
  });
});
