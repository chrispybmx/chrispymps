import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const ROLES = 'CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;';
const sql = (name: string) => readFileSync(`supabase/migrations/${name}`, 'utf8');

it('nobody can read who voted with the public key, the API still can', async () => {
  const db = new PGlite();
  const tables = ['spot_likes', 'spot_ratings', 'comment_likes', 'event_rsvps', 'event_live_presence']; // spot_riders manca apposta
  try {
    await db.exec(ROLES + tables.map(t => `CREATE TABLE ${t}(user_id text); INSERT INTO ${t} VALUES('u1'); ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY; CREATE POLICY p ON ${t} FOR SELECT USING(true);`).join('')
      + 'GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;');
    await db.exec(sql('20261225_private_votes_and_presence.sql'));
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`SET ROLE ${role}`);
      for (const t of tables) await expect(db.query(`SELECT * FROM ${t}`)).rejects.toThrow(/permission denied/);
      await db.exec('RESET ROLE');
    }
    await db.exec('SET ROLE service_role');
    for (const t of tables) {
      expect((await db.query(`SELECT * FROM ${t}`)).rows).toHaveLength(1);
      await db.exec(`INSERT INTO ${t} VALUES('u2'); UPDATE ${t} SET user_id='u3' WHERE user_id='u2'; DELETE FROM ${t} WHERE user_id='u3'`);
    }
  } finally { await db.close(); }
}, 20000);

it('the shared admin login limit blocks the sixth attempt, expires and clears', async () => {
  const db = new PGlite();
  const attempt = async (key = 'a') => (await db.query<{ s: number }>(`SELECT cm_login_attempt('${key}') s`)).rows[0].s;
  try {
    await db.exec(ROLES + sql('20261225_admin_login_limit.sql'));
    await db.exec('SET ROLE service_role');
    for (let i = 0; i < 5; i++) expect(await attempt()).toBe(0);
    expect(await attempt()).toBeGreaterThan(1700);
    expect(await attempt()).toBeGreaterThan(1700);
    expect(await attempt('b')).toBe(0);
    await db.exec("RESET ROLE; UPDATE cm_login_attempts SET blocked_until=now()-interval '1 second' WHERE key='a'; SET ROLE service_role");
    expect(await attempt()).toBe(0);
    await db.query("SELECT cm_clear_login_attempts('a')");
    for (let i = 0; i < 5; i++) expect(await attempt()).toBe(0);
    await db.exec('RESET ROLE; SET ROLE anon');
    await expect(attempt()).rejects.toThrow(/permission denied/);
    await expect(db.query('SELECT * FROM cm_login_attempts')).rejects.toThrow(/permission denied/);
  } finally { await db.close(); }
}, 20000);
