import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

type Call = { table: string; op: string; payload?: unknown; filters: unknown[][] };
const state = vi.hoisted(() => ({ calls: [] as Call[], failOn: '', deleteUser: vi.fn() }));

vi.mock('@/lib/newsletter-preferences', () => ({ newsletterPreferencesEnabled: () => false, chooseNewsletter: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabaseServer: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u1', email: 'rider@example.test' } } }) } }),
  supabaseAdmin: () => ({
    auth: { admin: { deleteUser: state.deleteUser } },
    from: (table: string) => {
      const call: Call = { table, op: '', filters: [] };
      state.calls.push(call);
      const query: Record<string, unknown> = {};
      for (const op of ['select', 'update', 'delete']) query[op] = (payload?: unknown) => { call.op = op; call.payload = payload; return query; };
      for (const filter of ['eq', 'neq', 'or', 'is', 'in']) query[filter] = (...args: unknown[]) => { call.filters.push([filter, ...args]); return query; };
      query.then = (resolve: (value: unknown) => void) => resolve(
        state.failOn === table ? { data: null, error: { message: 'giu' } } : { data: table === 'spots' ? [{ id: 's1' }] : null, error: null });
      return query;
    },
  }),
}));

import { DELETE } from '@/app/api/user/delete/route';

const request = () => DELETE(new NextRequest('http://localhost/api/user/delete', { method: 'DELETE', headers: { authorization: 'Bearer t' } }));

beforeEach(() => {
  state.calls = []; state.failOn = '';
  state.deleteUser.mockReset().mockResolvedValue({ error: null });
  vi.stubEnv('MAILERLITE_API_KEY', '');
});

describe('cancellazione account', () => {
  it('stacca le foto dai contributi prima di cancellarli', async () => {
    expect((await request()).status).toBe(200);
    const detach = state.calls.findIndex(c => c.table === 'spot_photos' && (c.payload as { contribution_id?: null })?.contribution_id === null);
    const remove = state.calls.findIndex(c => c.table === 'spot_contributions' && c.op === 'delete');
    expect(detach).toBeGreaterThan(-1);
    expect(remove).toBeGreaterThan(detach);
    expect(state.deleteUser).toHaveBeenCalledWith('u1');
  });

  it('tiene gli spot già approvati anche se tornati in attesa', async () => {
    await request();
    const removed = state.calls.find(c => c.table === 'spots' && c.op === 'delete');
    expect(removed?.filters).toContainEqual(['is', 'approved_at', null]);
  });

  it('toglie il nome dalle foto inviate insieme allo spot e dagli eventi', async () => {
    await request();
    expect(state.calls.some(c => c.table === 'spot_photos' && c.filters.some(f => f[0] === 'in' && f[1] === 'spot_id'))).toBe(true);
    for (const table of ['event_rsvps', 'event_live_presence']) {
      expect(state.calls.some(c => c.table === table && c.op === 'delete')).toBe(true);
    }
  });

  it('non elimina il login se un passaggio fallisce', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    state.failOn = 'spot_contributions';
    expect((await request()).status).toBe(500);
    expect(state.deleteUser).not.toHaveBeenCalled();
  });
});
