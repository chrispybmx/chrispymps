import SecondaryPage from '@/components/SecondaryPage';
import page from '@/components/SecondaryPage.module.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import QRCode from 'qrcode';
import { LINKS } from '@/lib/constants';

export const metadata: Metadata = {
  title:       'Supporta Chrispy Maps',
  description: 'Vuoi supportare la mappa BMX italiana? Il modo migliore è aggiungere uno spot. Oppure dona via Revolut o Bitcoin.',
  alternates: { canonical: 'https://maps.chrispybmx.com/map/support' },
  openGraph: {
    title: 'Supporta Chrispy Maps',
    description: 'Vuoi supportare la mappa BMX italiana? Il modo migliore è aggiungere uno spot. Oppure dona via Revolut o Bitcoin.',
    url: 'https://maps.chrispybmx.com/map/support',
    siteName: 'Chrispy Maps',
    locale: 'it_IT',
    type: 'website',
    images: [{ url: '/opengraph-image', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image', title: 'Supporta Chrispy Maps', description: 'Vuoi supportare la mappa BMX italiana? Aggiungi uno spot o dona.' },
};

const DONATE = {
  revolut: 'https://revolut.me/chrispybmx',
  btc:     'bc1qlcm90tma74epqsv5gleme2xw3akeunxmhgj765',
};

export default async function SupportPage() {
  let btcQr = '';
  try {
    btcQr = await QRCode.toDataURL(`bitcoin:${DONATE.btc}`, {
      width:  200,
      margin: 1,
      color:  { dark: '#ff6a00', light: '#111111' },
    });
  } catch { /* fallback */ }

  return (
    <SecondaryPage title="Tieni viva la scena" intro="Chrispy Maps è gratuito e senza pubblicità, costruito nel tempo libero tra una session e l’altra. Funziona quanto le persone che lo alimentano.">
      <section className={page.section}>
        <h2 className={page.sectionHeading}>Aggiungi uno spot</h2>
        <p style={{ margin: '16px 0', lineHeight: 1.6 }}>È il contributo più utile: ogni posto nuovo aiuta altri rider a trovare dove girare. Serve un account gratuito e ogni spot viene controllato a mano.</p>
        <Link href="/map?add=1" className="btn-primary" style={{ textDecoration: 'none' }}>Aggiungi uno spot</Link>
      </section>

      <section className={page.section}>
        <h2 className={page.sectionHeading}>Fai una donazione</h2>
        <ul className={page.list}>
          <li>
            <a href={DONATE.revolut} target="_blank" rel="noopener noreferrer" className={page.row}>
              <span className={page.rowBody}>
                <span className={page.rowTitle}>Revolut</span>
                <span className={page.rowMeta}>@chrispybmx</span>
              </span>
              <span aria-hidden="true">→</span>
            </a>
          </li>
          <li style={{ display: 'flex', alignItems: 'flex-start', gap: 16, padding: '16px 0' }}>
            <span className={page.rowBody}>
              <span className={page.rowTitle}>Bitcoin</span>
              <span className={page.rowMeta}>Scansiona il QR o tocca l’indirizzo per selezionarlo</span>
              <code style={{ display: 'block', marginTop: 8, fontSize: 14, lineHeight: 1.6, wordBreak: 'break-all', userSelect: 'all' }}>{DONATE.btc}</code>
            </span>
            {btcQr && <img src={btcQr} alt="QR code dell’indirizzo Bitcoin" width={96} height={96} style={{ flexShrink: 0, borderRadius: 4 }} />}
          </li>
        </ul>
      </section>

      <p style={{ marginTop: 36, color: 'var(--gray-400)', lineHeight: 1.6 }}>
        Ci sono mille app di mappe. Nessuna è fatta da chi fa BMX, per chi fa BMX. Chrispy Maps esiste perché la scena italiana merita uno strumento suo.{' '}
        <a href={LINKS.instagram} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--orange)' }}>@chrispy_bmx</a>
      </p>
    </SecondaryPage>
  );
}
