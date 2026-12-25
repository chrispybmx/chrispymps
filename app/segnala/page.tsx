import type { Metadata } from 'next';
import SecondaryPage from '@/components/SecondaryPage';
import { APP_CONFIG } from '@/lib/constants';
import SegnalaForm from './SegnalaForm';

export const metadata: Metadata = {
  title: 'Segnala un contenuto',
  description: 'Segnala una foto, uno spot o un commento che viola i tuoi diritti, le regole o la legge.',
  alternates: { canonical: `${APP_CONFIG.url}/segnala` },
};

export default async function SegnalaPage({ searchParams }: { searchParams: Promise<{ url?: string | string[] }> }) {
  const { url } = await searchParams;
  // Solo percorsi interni: il modulo non si apre gia' compilato con un link qualsiasi.
  const page = typeof url === 'string' && /^\/(?!\/)/.test(url) ? url.slice(0, 500) : '';
  return (
    <SecondaryPage title="Segnala un contenuto" intro="Una foto tua, un volto, un posto vietato, un’offesa: dimmi dove si trova e cosa non va. Non serve un account.">
      <SegnalaForm initialUrl={page} />
    </SecondaryPage>
  );
}
