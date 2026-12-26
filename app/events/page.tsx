import { APP_CONFIG } from '@/lib/constants';
import type { Metadata } from 'next';
import EventsCalendar, { type CalendarEvent } from './EventsCalendar';
import { ProponiEventoBtn } from '@/components/CommunityActions';
import SecondaryPage from '@/components/SecondaryPage';
import { todayInRome } from '@/lib/event-dates';
import { PUBLIC_EVENT_COLUMNS } from '@/lib/events';
import { supabaseServer } from '@/lib/supabase';

export const metadata: Metadata = {
  title: 'Eventi BMX Italia: gare, jam e contest',
  description: 'Gare, jam, contest e raduni BMX, skate e scooter in Italia. Calendario eventi della community su Lokals Maps.',
  alternates: { canonical: `${APP_CONFIG.url}/events` },
  keywords: ['eventi BMX Italia', 'gare BMX', 'jam BMX', 'contest skate Italia', 'raduni scooter'],
  openGraph: {
    title: 'Eventi BMX | Lokals Maps',
    description: 'Calendario eventi BMX, skate e scooter in Italia.',
    url: `${APP_CONFIG.url}/events`,
    siteName: 'Lokals Maps',
    locale: 'it_IT',
    type: 'website',
    images: [{ url: '/opengraph-image', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image', site: '@chrispy_bmx', title: 'Eventi BMX | Lokals Maps' },
};

export const dynamic = 'force-dynamic';

async function getEvents(): Promise<CalendarEvent[]> {
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from('events')
    .select(`${PUBLIC_EVENT_COLUMNS}, spot:spots(name, slug)`)
    .eq('status', 'published')
    .order('event_date', { ascending: true });

  if (error) {
    // Database giu' non vuol dire «nessun evento»: meglio la pagina di errore con «Riprova».
    console.error('[events/page] Supabase error:', error.message);
    throw new Error('Could not load events');
  }

  return (data ?? []) as unknown as CalendarEvent[];
}

export default async function EventsPage() {
  const events = await getEvents();

  return (
    <SecondaryPage title="Eventi" intro="Gare, jam e contest BMX in Italia e nel mondo." action={<ProponiEventoBtn />}>
      <EventsCalendar events={events} today={todayInRome()} />
    </SecondaryPage>
  );
}
