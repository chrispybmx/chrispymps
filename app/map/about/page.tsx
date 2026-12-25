import SecondaryPage from '@/components/SecondaryPage';
import page from '@/components/SecondaryPage.module.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import { LINKS } from '@/lib/constants';

export const metadata: Metadata = {
  title:       'Chi siamo',
  description: 'RideLokals è la mappa BMX street italiana, community-driven. Creata da Chrispy per la scene italiana.',
  alternates: { canonical: 'https://maps.chrispybmx.com/map/about' },
  openGraph: {
    title: 'Chi siamo | RideLokals',
    description: 'RideLokals è la mappa BMX street italiana, community-driven. Creata da Chrispy per la scene italiana.',
    url: 'https://maps.chrispybmx.com/map/about',
    siteName: 'RideLokals',
    locale: 'it_IT',
    type: 'website',
    images: [{ url: '/opengraph-image', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image', title: 'Chi siamo | RideLokals', description: 'RideLokals è la mappa BMX street italiana, community-driven.' },
};

export default function AboutPage() {
  return (
    <SecondaryPage title="Chi siamo">
      <div style={{ display: 'grid', gap: 16, maxWidth: 640, lineHeight: 1.7 }}>
        <p style={{ margin: 0 }}>
          RideLokals è un progetto indipendente di{' '}
          <a href={LINKS.instagram} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--orange)' }}>Christian “Chrispy” Ceresato</a>, rider BMX con base a Merano.
        </p>
        <p style={{ margin: 0 }}>
          L’obiettivo è semplice: una mappa completa e aggiornata degli spot BMX street in Italia, tenuta viva dalla community.
        </p>
        <p style={{ margin: 0 }}>
          Ogni spot viene controllato prima di apparire sulla mappa. Lo fa Chrispy: guarda le foto, verifica la posizione e approva.
        </p>
        <p style={{ margin: 0 }}><Link href="/" className={page.action}>Apri la mappa</Link></p>
      </div>

      <section className={page.section} style={{ marginTop: 40 }}>
        <h2 className={page.sectionHeading}>Privacy</h2>
        <p style={{ margin: '16px 0', lineHeight: 1.7 }}>
          Per l’account chiediamo email, username e data di nascita. Quello che pubblichi (spot, foto, commenti) lo vedono tutti. Non vendiamo dati e non usiamo cookie di tracciamento. Per lasciare la newsletter basta il link in fondo a ogni messaggio.{' '}
          <Link href="/privacy" style={{ color: 'var(--orange)' }}>Leggi l’informativa</Link>
        </p>
      </section>

      <section className={page.section}>
        <h2 className={page.sectionHeading}>Contatti</h2>
        <p style={{ margin: '16px 0', lineHeight: 1.7 }}>
          Problemi tecnici, segnalazioni o collaborazioni:{' '}
          <a href={LINKS.mailContact} style={{ color: 'var(--orange)' }}>christian.ceresato@gmail.com</a>
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <a href={LINKS.instagram} target="_blank" rel="noopener noreferrer" className={page.action}>Instagram</a>
          <a href={LINKS.youtube} target="_blank" rel="noopener noreferrer" className={page.action}>YouTube</a>
        </div>
      </section>
    </SecondaryPage>
  );
}
