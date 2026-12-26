export const runtime     = 'edge';
export const alt         = 'Lokals Maps: la mappa degli spot BMX, skate e scooter fatta da chi gira';
export const size        = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Immagine gia' pronta: usa i font del marchio e la mappa vera del sito.
export default async function Image() {
  const png = await fetch(new URL('./_brand/og.png', import.meta.url)).then(res => res.arrayBuffer());
  return new Response(png, { headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400' } });
}
