-- Chiude la LETTURA diretta con la chiave pubblica (quella nel bundle del
-- browser) di chi ha messo mi piace, voti, "ci ho girato", adesioni agli eventi
-- e posizione live.
--
-- Perche' e' sicuro: nessun componente del sito legge queste tabelle con la
-- chiave pubblica. Passa tutto dalle API con la service role:
--   spot_likes          -> app/api/spot-likes, app/api/swipe
--   spot_ratings        -> app/api/spot-ratings
--   comment_likes       -> app/api/comment-likes, app/api/comments
--   spot_riders         -> app/api/riders
--   event_rsvps         -> app/api/events/jamroma/rsvp
--   event_live_presence -> app/api/events/jamroma/presence
-- I totali (likes_count, avg_rating) stanno su spots e comments e restano visibili.
--
-- Non cancella e non modifica nessuna riga. Da eseguire dopo il tuo ok.
BEGIN;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['spot_likes','spot_ratings','comment_likes','spot_riders','event_rsvps','event_live_presence'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
    IF has_table_privilege('anon', 'public.' || t, 'SELECT') OR has_table_privilege('authenticated', 'public.' || t, 'SELECT') THEN
      RAISE EXCEPTION 'La tabella % e'' ancora leggibile: controlla i grant ereditati', t;
    END IF;
  END LOOP;
END $$;
COMMIT;

-- ROLLBACK (riapre la lettura): GRANT SELECT ON public.<tabella> TO anon, authenticated;
