import { describe, expect, it } from 'vitest';
import { justTaken, placeFromPhotos } from '@/lib/photo-place';

const bra = { lat: 45.4384, lon: 10.9916 };

describe('posizione dalle foto', () => {
  it('usa la prima foto che ha una posizione', () => {
    expect(placeFromPhotos([{}, bra, { lat: 45.4385, lon: 10.9917 }])).toEqual({ ...bra, spread: false });
  });
  it('segnala le foto scattate in posti diversi', () => {
    expect(placeFromPhotos([bra, { lat: 45.46, lon: 10.99 }])?.spread).toBe(true);
  });
  it('scarta posizioni mancanti, impossibili o 0,0', () => {
    expect(placeFromPhotos([])).toBeNull();
    expect(placeFromPhotos([{}, { lat: 0, lon: 0 }, { lat: 95, lon: 10 }, { lat: NaN, lon: 10 }, { lat: 45 }])).toBeNull();
  });
});

describe('foto appena scattata', () => {
  const now = Date.parse('2026-12-26T15:00:00Z');
  it('vale lo scatto dal modulo o la data della foto', () => {
    expect(justTaken([{}, { capturedAt: '2026-12-26T14:59:00Z' }], now)).toBe(true);
    expect(justTaken([{ takenAt: '2026-12-26T14:45:00Z' }], now)).toBe(true);
  });
  it('una foto di ieri, senza data o con data rotta non vale', () => {
    expect(justTaken([{ takenAt: '2026-12-25T15:00:00Z' }, {}, { takenAt: 'boh' }], now)).toBe(false);
  });
});
