-- Limite ai tentativi di login admin condiviso fra tutti i server.
-- Oggi il conteggio vive nella memoria di ogni istanza: su Vercel un attacco
-- distribuito su piu' istanze riparte da zero ogni volta.
-- La chiave e' un'impronta dell'IP, non l'IP. Le righe vecchie si cancellano da sole.
-- Finche' questa migrazione non e' applicata il sito usa solo il limite locale.
begin;
create table if not exists public.cm_login_attempts (
 key text primary key,
 attempts integer not null default 0,
 window_start timestamptz not null default now(),
 blocked_until timestamptz not null default '-infinity'
);
alter table public.cm_login_attempts enable row level security;
revoke all on public.cm_login_attempts from public, anon, authenticated;

-- Conta un tentativo. Risponde 0 se e' ammesso, altrimenti i secondi da aspettare.
create or replace function public.cm_login_attempt(p_key text) returns integer
language plpgsql security definer set search_path=public,pg_temp as $$
declare stamp timestamptz:=clock_timestamp(); r public.cm_login_attempts;
begin
 delete from public.cm_login_attempts where window_start<stamp-interval '1 day' and blocked_until<stamp;
 insert into public.cm_login_attempts as a(key,attempts,window_start) values(p_key,1,stamp)
 on conflict (key) do update set
  attempts=case when a.blocked_until>stamp then a.attempts when a.blocked_until>'-infinity' or a.window_start<stamp-interval '15 minutes' then 1 else a.attempts+1 end,
  window_start=case when a.blocked_until>stamp then a.window_start when a.blocked_until>'-infinity' or a.window_start<stamp-interval '15 minutes' then stamp else a.window_start end,
  blocked_until=case when a.blocked_until>stamp then a.blocked_until when a.blocked_until>'-infinity' or a.window_start<stamp-interval '15 minutes' then '-infinity'
   when a.attempts>=5 then stamp+interval '30 minutes' else a.blocked_until end
 returning * into r;
 if r.blocked_until>stamp then return greatest(1,ceil(extract(epoch from r.blocked_until-stamp)))::integer; end if;
 return 0;
end $$;
create or replace function public.cm_clear_login_attempts(p_key text) returns void
language sql security definer set search_path=public,pg_temp as $$ delete from public.cm_login_attempts where key=p_key $$;
revoke all on function public.cm_login_attempt(text) from public, anon, authenticated;
revoke all on function public.cm_clear_login_attempts(text) from public, anon, authenticated;
grant execute on function public.cm_login_attempt(text) to service_role;
grant execute on function public.cm_clear_login_attempts(text) to service_role;
commit;
