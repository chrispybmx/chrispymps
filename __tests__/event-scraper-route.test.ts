import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const state = vi.hoisted(() => ({ inserted: [] as Record<string, unknown>[], updates: [] as { fields: Record<string, unknown>; filters: unknown[][] }[], admin: true, hits: [{ id: 'e1' }] as unknown[] }));
const mocks = vi.hoisted(() => ({ collect: vi.fn(), send: vi.fn() }));
vi.mock('@/lib/event-scraper/collect', () => ({ collectEvents: mocks.collect }));
vi.mock('@/lib/email', () => ({ sendEventsDigest: mocks.send }));
vi.mock('@/lib/moderation-notice', () => ({ notifyModeration: vi.fn(), readReason: () => null, REASON_REQUIRED: 'motivo' }));
vi.mock('@/lib/auth', () => ({ generateEventActionToken: () => 'tok', isAdminAuthenticated: async () => state.admin }));
vi.mock('@/lib/supabase', () => ({ supabaseAdmin: () => ({ from: () => ({
  select: () => ({
    gte: async () => ({ data: [], error: null }),
    eq: () => ({ maybeSingle: async () => ({ data: { title: 'x', submitted_by_user_id: null, scraped_at: '2027-01-01', event_date: '2027-04-10T00:00:00+00:00', source_aggregator: 'fatbmx' }, error: null }) }),
  }),
  insert: (row: Record<string, unknown>) => { state.inserted.push(row); return { select: () => ({ single: async () => ({ data: { id: 'e1' }, error: null }) }) }; },
  update: (fields: Record<string, unknown>) => {
    const call = { fields, filters: [] as unknown[][] }; state.updates.push(call);
    const chain = { eq: (...a: unknown[]) => { call.filters.push(a); return chain; }, not: (...a: unknown[]) => { call.filters.push(a); return chain; }, neq: (...a: unknown[]) => { call.filters.push(a); return chain; }, select: async () => ({ data: state.hits, error: null }), then: (ok: (v: unknown) => unknown) => ok({ error: null }) };
    return chain;
  },
}) }) }));

import { GET } from '@/app/api/internal/scrape-events/route';
import { DELETE, PATCH, POST } from '@/app/api/admin/events/route';

const cron = (token?: string) => GET(new NextRequest('https://x.it/api/internal/scrape-events', { headers: token ? { authorization: `Bearer ${token}` } : {} }));
const admin = (method: string, body: unknown) => new Request('https://x.it/api/admin/events', { method, body: JSON.stringify(body) });

beforeEach(() => {
  Object.assign(state, { inserted: [], updates: [], admin: true, hits: [{ id: 'e1' }] });
  mocks.send.mockReset(); mocks.collect.mockReset();
  mocks.collect.mockResolvedValue({ fresh: [{ title: 'NoFate Street Jam', start: '2027-04-10', end: null, city: 'Marseille', venue: null, countryCode: 'FR', sourceUrl: 'https://www.fatbmx.com/calendar', source: 'fatbmx', place: { lat: 43.3, lng: 5.4, city: 'Marseille' } }], updated: [], moved: [], news: [], failures: [], postponed: 0, counts: {} });
  vi.stubEnv('CRON_SECRET', 'segreto');
});

describe('giro settimanale eventi', () => {
  it('senza chiave giusta non parte', async () => {
    expect((await cron()).status).toBe(401);
    expect((await cron('sbagliat')).status).toBe(401);
    vi.stubEnv('CRON_SECRET', '');
    expect((await cron('undefined')).status).toBe(401);
    expect(mocks.collect).not.toHaveBeenCalled();
  });
  it('salva in attesa, mai pubblicato, e manda una sola email', async () => {
    const response = await cron('segreto');
    expect(await response.json()).toMatchObject({ ok: true, saved: 1 });
    expect(state.inserted).toEqual([expect.objectContaining({ status: 'draft', moderation_status: 'pending', country: 'France', discipline: 'street', slug: 'nofate-street-jam-2027-04-10' })]);
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });
  it('scrive la data nuova solo su eventi della stessa fonte', async () => {
    const now = { title: 'X', start: '2027-05-01', end: null, city: null, venue: null, countryCode: 'FR', sourceUrl: 'https://www.fatbmx.com/calendar', source: 'fatbmx' };
    mocks.collect.mockResolvedValue({ fresh: [], updated: [{ known: { id: 'e9', title: 'X', start: '2027-04-10', end: null }, now }], moved: [], news: [], failures: [], postponed: 0, counts: {} });
    expect(await (await cron('segreto')).json()).toMatchObject({ updated: 1 });
    expect(state.updates[0].fields).toMatchObject({ event_date: '2027-05-01', date_end: null });
    expect(state.updates[0].fields).not.toHaveProperty('status');
    expect(state.updates[0].filters).toEqual([['id', 'e9'], ['source_aggregator', 'fatbmx'], ['moderation_status', 'rejected']]);
  });
  it("se l'email non parte il giro risulta fallito", async () => {
    mocks.send.mockRejectedValue(new Error('no'));
    expect((await cron('segreto')).status).toBe(503);
  });
});

describe('decisione dalla dashboard', () => {
  it('pubblica solo un evento ancora in attesa', async () => {
    expect((await PATCH(admin('PATCH', { id: 'e1', action: 'approve' }))).status).toBe(200);
    expect(state.updates[0].fields).toEqual({ status: 'published', moderation_status: 'published' });
    expect(state.updates[0].filters).toContainEqual(['moderation_status', 'pending']);
    state.hits = [];
    expect((await PATCH(admin('PATCH', { id: 'e1', action: 'reject' }))).status).toBe(409);
  });
  it('una data corretta a mano non sara piu toccata dallo scraper', async () => {
    await POST(admin('POST', { id: 'e1', title: 'x', event_date: '2027-04-10' }));
    expect(state.updates[0].fields).not.toHaveProperty('source_aggregator');
    await POST(admin('POST', { id: 'e1', title: 'x', event_date: '2027-04-12T10:00' }));
    expect(state.updates[1].fields).toMatchObject({ source_aggregator: 'manual' });
  });
  it('rifiuta chi non e admin e azioni sconosciute', async () => {
    expect((await PATCH(admin('PATCH', { id: 'e1', action: 'boh' }))).status).toBe(400);
    state.admin = false;
    expect((await PATCH(admin('PATCH', { id: 'e1', action: 'approve' }))).status).toBe(401);
  });
  it('eliminare un evento dello scraper lo segna rifiutato, cosi non torna', async () => {
    expect((await DELETE(admin('DELETE', { id: 'e1' }))).status).toBe(200);
    expect(state.updates[0].fields).toEqual({ status: 'draft', moderation_status: 'rejected' });
  });
});
