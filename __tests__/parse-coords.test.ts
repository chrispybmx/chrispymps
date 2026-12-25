import { describe, expect, it } from 'vitest';
import { parseCoordInput } from '@/lib/parse-coords';

describe('coordinate scritte a mano', () => {
  it.each([
    ['45.4384,10.9916', 45.4384, 10.9916],
    ['45.4384, 10.9916', 45.4384, 10.9916],
    ['-33.8688,151.2093', -33.8688, 151.2093],
    ['45,4384 10,9916', 45.4384, 10.9916],
    ['https://www.google.com/maps/@45.4384,10.9916,17z', 45.4384, 10.9916],
    ['46,66343° N, 11,15918° E', 46.66343, 11.15918],
  ])('legge %s', (input, lat, lon) => {
    expect(parseCoordInput(input)).toEqual({ lat, lon });
  });
  it('rifiuta un testo qualsiasi', () => { expect(parseCoordInput('piazza bra')).toBeNull(); });
});
