-- Il codice crea anche notifiche per risposte, like ai commenti e spot vicini,
-- ma il vincolo originale ammette solo tre tipi: quelle righe vengono rifiutate.
-- Non cancella e non modifica nessuna riga. Da eseguire a mano nel SQL Editor.
--
-- Prima, per vedere il vincolo attuale:
--   select conname, pg_get_constraintdef(oid) from pg_constraint
--   where conrelid = 'public.notifications'::regclass and contype = 'c';

begin;
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('spot_approved', 'spot_rejected', 'comment_on_spot', 'comment_reply', 'comment_like', 'spot_nearby'));
commit;
