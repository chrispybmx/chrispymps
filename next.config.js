const site = require('./lib/site.json');

/** @type {import('next').NextConfig} */

// Security headers STATICI — non includono CSP perché il CSP è generato
// dinamicamente nel middleware con un nonce per-request (anti-XSS).
const securityHeaders = [
  // Impedisce il click-jacking (iframe embedding)
  { key: 'X-Frame-Options', value: 'DENY' },
  // Impedisce il MIME-type sniffing
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Forza HTTPS per 1 anno, inclusi sottodomini
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains; preload' },
  // Limita le informazioni nel Referrer header
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Disabilita funzionalità browser non necessarie
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), payment=()' },
  // XSS Protection per browser legacy
  { key: 'X-XSS-Protection', value: '1; mode=block' },
  // NOTA: Content-Security-Policy è stato spostato in middleware.ts
  // per supportare nonce-based CSP (rimuove unsafe-inline da script-src).
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ['@electric-sql/pglite'],
  typescript: { ignoreBuildErrors: false },
  eslint: { ignoreDuringBuilds: false },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
      { protocol: 'https', hostname: '*.supabase.in' },
      { protocol: 'https', hostname: 'i.ytimg.com' },
    ],
  },
  async headers() {
    return [
      {
        // Applica gli header di sicurezza a tutte le route
        source: '/(.*)',
        headers: securityHeaders,
      },
      { source: '/admin/session-reports/:path*', headers: [
        { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'Referrer-Policy', value: 'same-origin' },
      ] },
      { source: '/messaggi/:path*', headers: [
        { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'Referrer-Policy', value: 'same-origin' },
      ] },
    ];
  },
  async rewrites() {
    return [
      // La home "/" serve il contenuto di "/map" senza redirect visibile —
      // così l'URL in barra rimane quello del dominio (niente /map superfluo)
      { source: '/', destination: '/map' },
    ];
  },
  async redirects() {
    // Cambio dominio: gli indirizzi in previousUrls (lib/site.json) portano al
    // nuovo, stesso percorso. Restano sul vecchio: API e moduli WordPress, foto
    // delle email gia' inviate, link di conferma e login, service worker, file
    // di verifica di Google e IndexNow.
    const vecchi = site.previousUrls.map(url => ({
      source: '/:path((?!api/|newsletter/|auth/|sw\\.js|register-sw\\.js|google[0-9a-f]+\\.html|[0-9a-f]{32}\\.txt).*)',
      has: [{ type: 'host', value: new URL(url).host }],
      destination: `${site.url}/:path`,
      // Permanente (308, per Google vale come 301): serve al cambio di indirizzo
      // in Search Console. Login e recupero password provati il 26/12/2026.
      permanent: true,
    }));
    // Redirect /map rimosso — il rewrite / → /map è sufficiente.
    // Mantenere entrambi creava una redirect chain inutile.
    return vecchi;
  },
};

module.exports = nextConfig;
