import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { generateEventActionToken } from '@/lib/auth';
import { APP_CONFIG } from '@/lib/constants';
import { sendEventsDigest } from '@/lib/email';
import { addDays, eventDay, todayInRome } from '@/lib/event-dates';
import { collectEvents, type FoundEvent, type KnownEvent } from '@/lib/event-scraper/collect';
import { countryName } from '@/lib/event-scraper/countries';
import { buildDigest, type SavedEvent } from '@/lib/event-scraper/digest';
import { downloadSource, searchPlace } from '@/lib/event-scraper/http';
import { discipline, level } from '@/lib/event-scraper/merge';
import { slugify } from '@/lib/slugify';
import { supabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const WORK_MS = 220_000;

const toRow = (e: FoundEvent) => ({
  title: e.title.slice(0, 200), description: '',
  city: e.place?.city ?? e.city, location: e.venue ?? e.city,
  country: countryName(e.countryCode), country_code: e.countryCode,
  event_date: e.start, date_end: e.end, discipline: discipline(e.title), level: level(e),
  source_url: e.sourceUrl, source_aggregator: e.source, scraped_at: new Date().toISOString(),
  lat: e.place?.lat ?? null, lng: e.place?.lng ?? null, slug: `${slugify(e.title)}-${e.start}`,
  status: 'draft', moderation_status: 'pending', submitted_by_username: 'ChrispyBot',
});

/** Ogni lunedi', da Vercel Cron. Mette gli eventi nuovi in attesa: li pubblica solo l'admin. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const supplied = req.headers.get('authorization') ?? '';
  const expected = `Bearer ${secret}`;
  if (!secret || Buffer.byteLength(supplied) !== Buffer.byteLength(expected)
    || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) return new NextResponse(null, { status: 401 });

  const started = Date.now();
  const today = todayInRome();
  try {
    const sb = supabaseAdmin();
    // Anche i rifiutati: un evento scartato non deve tornare ogni lunedi'.
    const { data, error } = await sb.from('events')
      .select('title, event_date, date_end, city, country_code, moderation_status')
      .gte('event_date', addDays(today, -60));
    if (error) throw error;
    const known: KnownEvent[] = (data ?? []).map((e) => ({
      title: e.title, start: eventDay(e), end: e.date_end?.slice(0, 10) ?? null, city: e.city,
      countryCode: e.country_code, rejected: e.moderation_status === 'rejected',
    }));

    const harvest = await collectEvents({
      today, known, download: downloadSource, search: searchPlace(false), hasTime: () => Date.now() - started < WORK_MS,
    });

    const saved: SavedEvent[] = [];
    for (const event of harvest.fresh) {
      const { data: row, error: insertError } = await sb.from('events').insert(toRow(event)).select('id').single();
      if (row) saved.push({ id: row.id, event });
      // 23505 = slug gia' presente: Vercel puo' lanciare lo stesso giro due volte.
      else if (insertError?.code !== '23505') harvest.failures.push(`${event.title}: non salvato`);
    }

    const digest = buildDigest(harvest, saved, {
      dashboard: `${APP_CONFIG.url}/admin?tab=events`,
      approve: (id) => `${APP_CONFIG.url}/api/admin/events/moderate?action=approve&token=${generateEventActionToken(id, 'approve')}`,
      reject: (id) => `${APP_CONFIG.url}/api/admin/events/moderate?action=reject&token=${generateEventActionToken(id, 'reject')}`,
    });
    if (digest) await sendEventsDigest(digest);

    return NextResponse.json({
      ok: true, saved: saved.length, moved: harvest.moved.length, news: harvest.news.length,
      postponed: harvest.postponed, failures: harvest.failures, sources: harvest.counts,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[scrape-events]', error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
