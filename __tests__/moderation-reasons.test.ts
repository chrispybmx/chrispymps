import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({ rows: [] as unknown[], ops: [] as string[], send: vi.fn(), rpc: vi.fn(), login: vi.fn() }));
vi.mock('resend', () => ({ Resend: vi.fn(function () { return { emails: { send: m.send } }; }) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ isAdminAuthenticated: async () => true, loginAdmin: m.login, adminSessionCookieHeader: () => 'a=b', verifyRejectToken: () => null, verifyEventActionToken: () => 'ev' }));
vi.mock('@/lib/supabase', () => ({ supabaseAdmin: () => ({
  auth: { getUser: async () => ({ data: { user: { id: 'u1', email: 'u@example.com' } }, error: null }), admin: { getUserById: async () => ({ data: { user: { email: 'rider@example.com' } }, error: null }) } },
  rpc: (...args: unknown[]) => ({ abortSignal: () => m.rpc(...args) }),
  from: (table: string) => {
    let op = 'select';
    const done = () => { m.ops.push(`${table}:${op}`); return Promise.resolve(m.rows.shift() ?? { data: null, error: null }); };
    const c: Record<string, unknown> = {};
    for (const k of ['select', 'eq', 'order', 'limit']) c[k] = () => c;
    for (const k of ['insert', 'update', 'delete']) c[k] = () => { op = k; return c; };
    c.single = done; c.maybeSingle = done;
    c.then = (a: (v: unknown) => unknown, b: (e: unknown) => unknown) => done().then(a, b);
    return c;
  },
}) }));
import { POST as reject } from '@/app/api/admin/reject/route';
import { DELETE as deleteComment } from '@/app/api/admin/comments/route';
import { POST as closeFlag } from '@/app/api/admin/flags/route';
import { POST as moderateEvent } from '@/app/api/admin/events/moderate/route';
import { POST as submitNews } from '@/app/api/submit-news/route';
import { POST as submitEvent } from '@/app/api/submit-event/route';
import { POST as login } from '@/app/api/admin/login/route';
import { isOwnUpload } from '@/lib/own-upload';

const ID = '22222222-2222-4222-8222-222222222222';
const req = (body: unknown, headers = {}) => new NextRequest('http://localhost/api/x', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
beforeEach(() => {
  m.rows = []; m.ops = []; m.rpc.mockReset().mockResolvedValue({ data: 0, error: null });
  m.send.mockReset().mockResolvedValue({ data: {}, error: null }); m.login.mockReset().mockReturnValue({ success: false });
  vi.stubEnv('RESEND_API_KEY', 'test-only'); vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
});

describe('written reasons', () => {
  it('no decision happens without a reason', async () => {
    expect((await reject(req({ spot_id: ID }))).status).toBe(400);
    expect((await reject(req({ spot_id: ID, reason: '  no ' }))).status).toBe(400);
    expect((await deleteComment(req({ comment_id: ID }))).status).toBe(400);
    expect((await moderateEvent(req({ token: 't', azione: 'reject' }))).status).toBe(400);
    expect((await closeFlag(req({ id: ID }))).status).toBe(400);
    expect(m.ops).toEqual([]);
  });
  it('the rider gets the escaped reason and a way to reply', async () => {
    m.rows = [{ data: { name: 'Park', slug: 'park', status: 'pending', submitted_by_user_id: 'u1' }, error: null }, { data: [{ id: ID }], error: null }];
    expect(await (await reject(req({ spot_id: ID, reason: 'Posto <b>privato</b>' }))).json()).toEqual({ ok: true });
    const mail = m.send.mock.calls[0][0];
    expect(mail).toMatchObject({ to: 'rider@example.com', subject: 'Spot «Park»: non approvato' });
    expect(mail.replyTo).toContain('@');
    expect(mail.html).toContain('Posto &lt;b&gt;privato&lt;/b&gt;');
  });
  it('a mail failure is shown to the admin, the decision stays', async () => {
    m.rows = [{ data: [{ user_id: 'u1', text: 'spam' }], error: null }];
    m.send.mockResolvedValue({ data: null, error: { message: 'rate limited' } });
    expect(await (await deleteComment(req({ comment_id: ID, reason: 'È spam' }))).json()).toMatchObject({ ok: true, warning: expect.stringContaining('non inviata') });
  });
  it('closing a report answers whoever sent it', async () => {
    m.rows = [{ data: [{ reporter_email: 'ada@example.com' }], error: null }];
    expect((await closeFlag(req({ id: ID, outcome: 'Foto tolta' }))).status).toBe(200);
    expect(m.send.mock.calls[0][0].to).toBe('ada@example.com');
  });
});

describe('covers', () => {
  it('only the rider’s own upload is accepted', async () => {
    const base = 'https://x.supabase.co/storage/v1/object/public/spot-photos';
    expect(isOwnUpload(`${base}/news/u1_1_ab.jpg`, 'news', 'u1')).toBe(true);
    for (const url of ['https://evil.example/a.jpg', `${base}/news/u2_1.jpg`, `${base}/events/u1_1.jpg`, `${base}/news/u1_/../../x.jpg`, `${base}/news/u1_1.jpg?x=1`]) expect(isOwnUpload(url, 'news', 'u1')).toBe(false);
    expect((await submitNews(req({ title: 'Titolo', body: 'Un testo abbastanza lungo', access_token: 't', cover_url: 'https://evil.example/a.jpg' }))).status).toBe(400);
    expect((await submitEvent(req({ title: 'Titolo', event_date: '2027-01-01', access_token: 't', cover_url: 'https://evil.example/a.jpg' }))).status).toBe(400);
    expect(m.ops).toEqual([]);
  });
});

describe('shared admin login limit', () => {
  it('stops before checking the password when the database says wait', async () => {
    m.rpc.mockResolvedValue({ data: 1800, error: null });
    const res = await login(req({ password: 'x' }, { 'x-real-ip': 'shared-1' }));
    expect(res.status).toBe(429); expect(res.headers.get('Retry-After')).toBe('1800'); expect(m.login).not.toHaveBeenCalled();
  });
  it('still works before the migration is applied', async () => {
    m.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
    expect((await login(req({ password: 'x' }, { 'x-real-ip': 'shared-2' }))).status).toBe(401);
  });
});
