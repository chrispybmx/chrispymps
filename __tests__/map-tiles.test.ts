import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/* CARTO chiede una chiave: le mappe che lo usavano mostravano "API KEY REQUIRED". */
it('nessuna mappa usa riquadri che richiedono una chiave', () => {
  const files = ['app', 'components', 'lib'].flatMap(dir =>
    (readdirSync(dir, { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f)).map(f => join(dir, f)));
  expect(files.length).toBeGreaterThan(100);
  expect(files.filter(f => readFileSync(f, 'utf8').includes('cartocdn.com'))).toEqual([]);
});
