---
title: lessons
type: note
permalink: ai/antigravity/tasks/lessons
---

# Lessons — pattern imparati

## 2026-07-22 — `ADD COLUMN IF NOT EXISTS ... REFERENCES` è un no-op se la colonna esiste
**Bug:** l'upload foto su spot esistenti falliva sempre con 500. Causa: `spot_photos.uploaded_by`
aveva una FK verso la tabella legacy `contributors`. La migration `20260429_phase1_contributions.sql`
usava `ALTER TABLE spot_photos ADD COLUMN IF NOT EXISTS uploaded_by UUID REFERENCES auth.users(id)`,
ma la colonna **esisteva già** → con `IF NOT EXISTS` Postgres salta l'intera clausola, `REFERENCES`
compreso. La vecchia FK è rimasta. Ogni insert con `uploaded_by = auth.users.id` violava la FK (23503).
**Fix:** DROP + ADD del constraint corretto in una migration dedicata.
**Pattern:** per aggiungere/cambiare una FK su colonna che potrebbe già esistere, MAI affidarsi a
`ADD COLUMN IF NOT EXISTS ... REFERENCES`. Fare `ALTER TABLE ... DROP CONSTRAINT IF EXISTS x` +
`ADD CONSTRAINT x FOREIGN KEY ...` esplicito.

## 2026-07-22 — Errori di insert vanno SEMPRE loggati
Lo stesso bug è vissuto nascosto perché in `/api/spot-photos` l'`insertErr` veniva scartato
(`return insertErr ? null : url`) senza log. Nessuna traccia in produzione. Loggare sempre
`err.code/message/details` sui path DB, anche quando si degrada in modo soft.

## 2026-07-22 — `spots.status` è un ENUM Postgres, non testo libero
`spot_status` = (pending, approved, rejected). Un PATCH con un valore fuori enum dà `22P02
invalid input value for enum`. Per il soft-delete è servito `ALTER TYPE spot_status ADD VALUE
'deleted'`. Verificare il tipo prima di assumere che una colonna di stato accetti nuovi valori.
Test sicuro del CHECK/enum: PATCH su una riga **non pubblica** (es. status=rejected) e ripristino
immediato — un PATCH su 0 righe non fa scattare il vincolo, quindi non prova nulla.

## 2026-07-23 — `tsc` verde NON garantisce che il build Next passi
Ho creato `app/api/spots/[id]/route.ts` accanto a `[slug]` già esistente. Next.js vieta due
slug dinamici diversi allo stesso livello (`You cannot use different slug names for the same
dynamic path`). `tsc --noEmit` passava, ma `next build` sarebbe fallito → il deploy Vercel si è
rotto e il sito è rimasto al deploy vecchio (405 sull'endpoint nuovo). **Pattern:** prima di
dichiarare fatta una modifica che tocca route/file structure Next, girare `next build`, non solo
`tsc`. Fix: PATCH/DELETE spostati in `[slug]/route.ts`, `params.slug` usato come UUID (UUID_RE
distingue id da slug). Verificato con endpoint live: PATCH/DELETE token fasullo → 401, id non-UUID → 400.

## 2026-07-23 — La clipboard di sistema è inaffidabile per incollare nel browser
Durante l'applicazione SQL via Chrome, `pbcopy` + `Cmd+V` ha incollato testo di un'ALTRA app
(l'utente lavorava in parallelo e la clipboard è stata sovrascritta tra copy e paste). Rischio di
eseguire testo sbagliato su un DB di produzione. **Pattern:** per testo breve ASCII usare `type`
diretto (attenzione all'auto-close delle virgolette di CodeMirror — verificare con screenshot
prima di eseguire). Non premere mai Run senza aver riletto ciò che c'è davvero nell'editor.

## 2026-07-23 — Egress Supabase FREE: comprimere le foto LATO SERVER, non fidarsi del client
Il banner "Grace period is over" era causato dall'egress (5GB/mese FREE) bruciato da foto a piena
risoluzione. I 5 path di upload facevano solo `sharp().rotate()` (strip EXIF) — nessun resize/compress.
Il client (AddSpotModal) comprimeva prima dell'upload, ma i path che NON passano dal client (o path
diversi) salvavano PNG da 1-3.5MB. **Pattern:** la compressione immagini va SEMPRE garantita lato
server (resize entro ~1600px + JPEG q85 via sharp mozjpeg) — il client è un'ottimizzazione, non la
difesa. Utility unica `lib/image.ts optimizeImage()`. Foto identiche su schermo, -85% peso.
Diagnosi: NON assumere che il consumo FREE sia MAU/DB — misurare. Qui 44 utenti, DB piccolo; il
driver era l'egress delle foto. Campionare `curl -o /dev/null -w %{size_download}` su qualche URL
pubblico dà subito il peso reale.

## 2026-07-23 — Sovrascrivere foto in-place mantiene gli URL nel DB
Per ricomprimere le foto esistenti senza toccare `spot_photos.url`: PUT sullo stesso storage path
con `x-upsert: true` + `Content-Type: image/jpeg`. Il path resta `.png` ma il contenuto/He header
è JPEG — il browser usa il content-type, non l'estensione. Attenzione: il CDN Supabase cachea la
versione pubblica (~1h), quindi un ri-listing subito dopo può ancora vedere le dimensioni vecchie;
verificare la validità via storage backend o sharp sul download, non fidarsi della cache CDN.

## 2026-07-24 — Fire-and-forget NON funziona su serverless (Vercel)
`bgUpload().catch(...)` in submit-spot avviava l'upload foto SENZA await, per rispondere veloce.
Su serverless il container viene congelato/terminato subito dopo il `return` della risposta: il
lavoro non-awaited non completa. Risultato: spot creati SENZA foto ("Rail sinigo in salita": 0
righe in spot_photos, 0 file in storage). **Pattern:** su Vercel/Lambda tutto il lavoro critico
va awaited PRIMA di rispondere. Per lavoro davvero async servono queue/cron/waitUntil, non
promise orfane. Inoltre: controllare SEMPRE l'errore degli insert (erano `await x.insert()` senza
check) e non lasciare risorse a metà — se le foto falliscono del tutto, cancellare lo spot appena
creato invece di lasciare un fantasma. Diagnosi: uno spot con 0 foto E 0 file storage sotto la sua
cartella = upload mai completato (non "foto cancellate").

## Ricorrente — questo progetto non ha CLI/psql per il DB
DDL solo via Supabase SQL Editor (browser). Nessun `DATABASE_URL`, nessun Personal Access Token
Management, `supabase` CLI non installato. Il service-role key fa solo PostgREST (no DDL).
Le migration si scrivono in `supabase/migrations/` per storico, ma vanno applicate a mano.

## 2026-08-19 — `git stash pop` può applicare a metà e non dirtelo in faccia
Per capire se certi errori console fossero miei o preesistenti ho fatto `git stash push -u`,
ricaricato, confrontato, poi `git stash pop`. Il pop ha ripristinato **solo i file untracked**:
le modifiche ai file tracked non sono rientrate, perché tre `.md` (README, SECURITY_PRIVACY_AUDIT,
competitor-analysis — riscritti di continuo da basic-memory) avevano modifiche locali che
confliggevano. Git ha abortito il merge, ma il messaggio utile (`error: Your local changes...
would be overwritten`) stava in cima all'output, e leggendo solo `tail` sembrava tutto a posto.
Lo stash per fortuna resta (`The stash entry is kept`), quindi niente è andato perso.
**Pattern:** dopo `git stash pop`/`apply` non fidarsi dell'exit code né della coda dell'output —
leggere l'output **intero** e verificare con `git status --short` che i file attesi siano tornati,
prima di continuare a scrivere. Se il repo ha file rumorosi rigenerati da tool esterni, pulirli
(`git checkout -- <file>`) prima di stashare, non dopo.

## 2026-08-19 — Il parser dei tipi di supabase-js legge la stringa letterale, non un template
Per rendere opzionale una colonna nuova (`spot_photos.source`) avevo fattorizzato la query in
`select(`*, spot_photos(${cols})`)`. `tsc` è esploso con `ParserError<Expected identifier>`:
il tipo di ritorno di `.select()` è dedotto **staticamente dal literal**, quindi un template
interpolato produce un tipo di errore, non uno `Spot`. **Pattern:** per query alternative scrivere
due `.select()` per esteso (uno con la colonna nuova, uno senza) e scegliere in base a `error`,
come già fa `app/api/events/route.ts` per il join opzionale. Costa qualche riga in più, ma i tipi
restano veri e il codice regge il periodo in cui la migration non è ancora applicata in produzione.

## 2026-08-19 — Un errore scritto nell'URL che nessuno legge è un errore che non esiste
Christian segnala: "il login con Google non funziona, non ti fa creare un profilo".
Indagine sistematica su tutti i confini, e il risultato è che **quasi tutto funzionava**:
bottone presente nel bundle di produzione (dal 9 luglio), provider Google `Enabled` su
Supabase con client_id reale, Site URL e Redirect URLs corretti, `/auth/v1/authorize`
risponde 302 verso Google, Google accetta la richiesta (nessun `redirect_uri_mismatch`
né `invalid_client`), route `/auth/callback` e `/auth/setup-username` raggiungibili,
RLS su `profiles` corretta (`profiles_own_insert` con `auth.uid() = id`), e
`setupGoogleUsername` inserisce davvero il profilo.

Il difetto certo era un altro: `/auth/callback` scriveva `?auth_error=...` nell'URL e
**nessun file leggeva quel parametro** (`grep -rn auth_error` → solo le due scritture).
In più `setup-username`, se la sessione non arrivava entro 6 secondi, faceva
`router.replace('/map')` senza dire nulla. Due strade diverse che finivano entrambe
sulla mappa identica a com'era: dal punto di vista del rider il bottone non faceva nulla.

**Pattern:** prima di cercare la causa di "non funziona", verificare se il fallimento è
*osservabile*. Un ramo di errore che non ha un lettore non è gestione dell'errore, è
silenzio con una variabile in più. E un errore mostrato in un toast da 2,5 secondi è
quasi altrettanto silenzioso: se il messaggio contiene istruzioni, serve un avviso che
resta finché l'utente lo chiude.

**Falsa pista utile:** avevo concluso che `/api/auth/set-username` non creasse il profilo
(aggiorna solo `user_metadata`). Vero, ma irrilevante: l'insert sta in `setupGoogleUsername`
lato client. Verificare chi altro fa il lavoro prima di dichiarare la causa radice.

## 2026-08-22 — Il soft-404 era davvero nei loading.tsx, e la prova e' lo status
Da inizio agosto il progetto conviveva con un limite noto: le route inesistenti
restituivano `200` invece di `404`, nonostante `notFound()` in `generateMetadata`,
`cache()` sulle query e `not-found.tsx` con noindex. La diagnosi era gia' scritta
(i `loading.tsx` di segmento flushano lo shell con 200 prima che `notFound()` possa
impostare il codice), ma il fix era rimasto sospeso perche' Christian aveva chiesto
di non toccare quei file.

Rimossi i tre `loading.tsx`, lo status e' diventato corretto. Verificato su build di
produzione servita in locale, non in dev:
`/map/citta-inesistente-xyz`, `/map/spot/questo-non-esiste`, `/news/non-esiste` e
`/map/Verona` (maiuscola) → **404 + noindex**; `/map/verona`, `/news/bmxnews-9`, `/`
→ **200 + index,follow**.

**Pattern:** per lo status HTTP non basta guardare la pagina renderizzata — `noindex`
nei metadata poteva far sembrare il problema risolto mentre il server continuava a
dire 200. La verifica giusta e' `curl -o /dev/null -w "%{http_code}"` su build di
produzione: in `next dev` il comportamento dei confini Suspense e' diverso.

**Prezzo del fix, da tenere presente:** quelle tre route hanno perso lo scheletro di
caricamento (la mappa aveva 69 righe di skeleton animato). Se la latenza si nota, il
fallback va rimesso dentro un `<Suspense>` interno alla pagina, DOPO il check di
esistenza — non come `loading.tsx` di segmento.

## 2026-08-22 — Una direttiva CSP sbagliata teneva spento il service worker da sempre
Cercando difetti residui in produzione, l'unico errore in console era:
`Creating a worker from '.../sw.js' violates the following Content Security Policy
directive: "worker-src blob:"`.

Non era il browser di test: l'header lo serviva il sito.
`worker-src blob:` autorizza **solo** i worker creati da URL blob. Il service worker
del progetto e' `/sw.js`, un file normale di pari origine, quindi la registrazione
veniva rifiutata a ogni visitatore. Conseguenze silenziose: nessuna cache offline,
nessuna cache delle tile OSM (piu' banda e mappa piu' lenta), pagina `/offline` mai
raggiungibile, e push notification impossibili — proprio la funzione discussa come
prossimo passo.

Fix: `worker-src 'self' blob:`.

**Pattern:** gli errori CSP non rompono niente in modo visibile — la pagina funziona,
solo che una capacita' non esiste. Vanno letti nella console di **produzione**, perche'
in sviluppo l'header puo' essere diverso. E vale la pena rileggere ogni direttiva
chiedendosi "questa lista copre davvero le risorse che il sito usa?", invece di
fidarsi che una policy restrittiva sia per definizione corretta.

## 2026-08-23 — Una query che caricava i dati e poi li buttava

`/api/spots` selezionava `spot_photos (url, position)`, ordinava, e teneva
`sorted[0]`. `photo_urls` restava vuoto. Sulla mappa la card espansa mostrava
quindi sempre una foto sola, e tutto il carosello — strip scroll-snap, puntini,
frecce, lightbox, piu' il workaround non-passivo per Safari — era codice
irraggiungibile. Misurato: 57 spot su 117 ne avevano piu' di una, 91 foto non
si vedevano.

Niente lo segnalava: tsc pulito, 122 test verdi, build verde, zero errori in
console. Un test avrebbe potuto coprirlo solo controllando il CONTRATTO della
rotta, non il suo tipo — `photo_urls` era dichiarato opzionale, quindi non
popolarlo era legale per TypeScript.

Lezione: quando una query carica dei campi che poi non compaiono nella risposta,
o la query e' sbagliata o la risposta lo e'. Vale la pena confrontare cosa si
chiede al database con cosa esce dalla rotta.

Costo della correzione, misurato: payload gzip da 11.2 KB a 12.7 KB. Gli URL
condividono un prefisso lungo, quindi 91 foto in piu' pesano 1.4 KB.

## 2026-08-23 — Due policy permissive in OR non restringono niente

`schema.sql` aveva dal primo giorno:

    create policy "public read photos of approved spots" on spot_photos
      for select using (exists(select 1 from spots
                                where spots.id = spot_photos.spot_id
                                  and spots.status = 'approved'));

Poi `20260429_phase1_contributions.sql` ha aggiunto la moderazione delle foto e
la policy corretta ("Public read approved photos", che guarda
`moderation_status`) — ma non ha rimosso la vecchia.

In Postgres le policy permissive sulla stessa operazione si sommano in OR:
basta che UNA passi. La nuova quindi non restringeva nulla, e ogni foto
caricata era pubblicamente leggibile prima di essere moderata.

Lezione: aggiungere una policy piu' stretta non stringe. Bisogna togliere
quella larga. Quando una migration introduce uno stato di moderazione, la
domanda da farsi e' «quali policy ESISTENTI ignorano questa colonna?».

Verifica: `select policyname, qual from pg_policies where tablename = '...' and cmd = 'SELECT';`

## 2026-08-23 — Il permesso di posizione chiesto prima di dare un motivo

`SpotMap` chiamava `getCurrentPosition` dentro l'init della mappa: il prompt di
sistema compariva entro un secondo dall'apertura, sopra al banner cookie, prima
che il rider sapesse cosa fosse il sito. Da quel permesso dipendeva tutto —
ordinamento per vicinanza, distanze sulle card, "portami li'" — e un no resta
appiccicato alle visite successive.

Peggio: la card di benvenuto diceva «attiva la posizione» e offriva un bottone
che si limitava a chiudersi. Il consiglio senza il mezzo per seguirlo.

Ora la richiesta automatica parte solo se il permesso c'e' gia' (Permissions
API, piu' un flag nostro in localStorage perche' Safari non espone
`geolocation` li' dentro). A tutti gli altri lo chiede un tap esplicito.

## 2026-08-24 — Le risposte opache: `response.ok` e' sempre falso

La cache delle tile non ha MAI funzionato. Non per il CSP (quello era un altro
bug, risolto ieri): per questo.

Leaflet carica le tile con dei tag `<img>`. Una richiesta di immagine
cross-origin parte in modalita' `no-cors`, e cio' che torna e' una **risposta
opaca**: corpo illeggibile, `status` a 0, `ok` sempre `false`. Quindi il
classico

    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());

scarta ogni singola tile, in silenzio, per sempre. Misurato: `chrispymaps-map`
a 0 voci dopo aver navigato la mappa.

Peggio, il tentativo di allegare un timestamp:

    new Response(await response.blob(), ...)

su una risposta opaca produce un corpo VUOTO. Se quella fosse finita in cache,
la mappa avrebbe mostrato buchi grigi al posto delle tile — un bug peggiore di
non avere cache.

Soluzione: rifare la richiesta in `mode: 'cors'` dentro il service worker.
tile.openstreetmap.org, basemaps.cartocdn.com e lo storage di Supabase mandano
tutti `access-control-allow-origin: *` (verificato con curl). Cosi' la risposta
e' leggibile, `ok` significa qualcosa e il corpo si puo' toccare.

Verificato dopo il fix, in Chrome vero, con il server SPENTO: 24 tile in cache
da 21.980 byte l'una, 118 spot, 17 pin disegnati, mappa perfettamente usabile.

Regola: dentro un service worker, `response.ok` non e' un controllo valido su
risorse di altra origine finche' non sai che la risposta non e' opaca.

## 2026-08-24 — Una cache senza tetto e' una bomba a orologeria

MAP_CACHE non aveva limiti. Le tile sono ~20 KB e navigare una citta' a piu'
zoom ne genera centinaia. Quando il browser sfonda la quota dell'origine non
cancella solo la cache piu' grossa: puo' buttare via TUTTO lo storage, precache
e pagina offline comprese. Le risposte opache contano poi molto piu' del loro
peso reale.

Aggiunto un tetto (600 tile, 60 foto) con scarto delle piu' vecchie. Il
controllo non gira a ogni scrittura — contare centinaia di chiavi per ogni tile
costerebbe piu' della tile — ma una volta su dieci.

Workbox risolve la stessa cosa con ExpirationPlugin({ maxEntries }). Vale la
pena leggere come lo fanno loro prima di scrivere il proprio.

## 2026-08-24 — Due elenchi della stessa cosa, in due file diversi

Il 19/08 e' arrivata la categoria `transition`. Il modale l'ha mostrata subito
perche' legge `TIPI_SPOT_SELEZIONABILI` da lib/constants. Il server no: dentro
submit-spot l'elenco dei tipi era ricopiato a mano dentro uno `z.enum([...])`,
e nessuno l'ha aggiornato.

Effetto: `transition` — che tolto `street` dai selezionabili era diventata la
PRIMA casella del selettore — rispondeva 422 a ogni invio. Con le foto gia'
caricate nello storage, perche' il pre-upload avviene al passo 2 e la categoria
si sceglie al passo 3. E con il messaggio «Dati non validi. Controlla tutti i
campi.», che non diceva quale campo.

Un rider che ci finiva sopra ricontrollava nome, posizione e foto — tutti
giusti — riprovava con la stessa categoria e falliva di nuovo. Per sempre.
Cinque giorni cosi'.

Niente lo segnalava: tsc pulito, test verdi, build verde. Le due liste erano
entrambe TypeScript valido, semplicemente diverse.

Regole che ne escono:
1. Un elenco di valori validi vive in UN posto solo. Se il server deve
   validare cio' che la UI offre, deve LEGGERE la stessa costante.
2. Buttare via le `issues` di zod in un `catch {}` costa caro: zod sapeva
   esattamente qual era il campo, e lo stavamo scartando.
3. Quando due file devono restare allineati e non si puo' derivare uno
   dall'altro, serve un test che confronti i due elenchi. Non verifica una
   funzione: verifica che non divergano.

Modo per trovarne altri: cercare `z.enum([` con valori scritti a mano e
chiedersi da dove vengono quei valori nella UI.

## 2026-08-24 — Aggiungere una colonna a un select la rompe tutta

Aggiunto `ostacoli` alla select di /api/spots. Build verde, tipi puliti, 137
test verdi. Poi la verifica dal vivo:

    {"ok":false,"error":"column spots.ostacoli does not exist"}
    spot restituiti: 0

La mappa completamente vuota. Postgrest non ignora una colonna che non
conosce: fa fallire l'INTERA query. Se avessi pubblicato il codice prima di
eseguire la migration, il sito sarebbe rimasto senza un solo spot.

E' lo stesso schema del rischio in scrittura che avevo gia' previsto per
l'insert di submit-spot — ma in lettura non ci avevo pensato. La differenza e'
che l'insert fallisce per una persona alla volta, la select per tutti insieme.

Regola: quando si aggiunge un campo a una query su una colonna che arriva con
una migration non ancora eseguita, servono DUE select — uno con il campo, uno
senza, e il ripiego sul secondo se il primo fallisce. Vale sia in lettura sia
in scrittura. Lo schema esisteva gia' nel progetto per `spot_photos.source`:
bastava riconoscere che era lo stesso caso.

Corollario sull'ordine di pubblicazione: migration PRIMA, codice DOPO. Il
ripiego serve a sopravvivere all'ordine sbagliato, non a renderlo indifferente.

Come l'ho trovato: non dai test, non dalla build. Da una curl su /api/spots
dopo aver costruito. Nessun controllo statico puo' sapere quali colonne
esistono davvero nel database.

## 2026-08-25 — Stale-while-revalidate sulla cosa che deve essere fresca

Il 24/08 ho messo /api/spots in stale-while-revalidate nel service worker, per
dare al sito una modalita' offline vera. Guadagno reale, ma con un costo che
non avevo pesato: SWR serve SEMPRE la copia vecchia e aggiorna dopo.

Il giorno dopo Natanael ha caricato «Thermal forum», Christian l'ha approvato e
non lo vedeva. Lo spot era a posto: approvato, tre foto, e l'API lo restituiva
(119 spot). Era il suo browser a mostrargli l'elenco di prima.

L'errore non e' tecnico, e' di categoria. Un elenco di spot su una mappa di
community non e' un asset statico: **e' la notizia**. Quando arriva qualcosa di
nuovo, quello E' il contenuto. SWR va bene per il guscio dell'app, per le
pagine, per le tile — non per il dato che cambia ed e' il motivo per cui uno
apre il sito.

Sostituito con rete-prima e tetto di 2,5 secondi: online si vede l'elenco
fresco, offline si ripiega sull'ultima copia buona. Misurato con il server
spento: ripiego in 342 ms, 119 spot, mappa navigabile. La rete che manca
fallisce subito, quindi il tetto non si sente quasi mai.

Seconda causa, indipendente: /api/spots diceva al CDN `s-maxage=300`. Cinque
minuti di invisibilita' per ogni spot approvato, e `revalidatePath` non tocca
quella cache perche' e' un header HTTP, non la ISR di Next. Portato a 60 con
stale-while-revalidate=300: risposta comunque immediata, ritardo massimo un
minuto.

Regola: prima di scegliere una strategia di cache, chiedersi «se questo dato
cambia, quanto puo' restare vecchio prima che sia un problema?». Per il guscio
sono giorni. Per l'elenco degli spot e' meno di un minuto.

## 2026-08-26 — Una GET non deve mai cambiare lo stato

L'email di notifica conteneva un link `/api/admin/approve?token=...` che
approvava lo spot al solo essere aperto. Il token era fatto bene — HMAC-SHA256
con segreto, scadenza 72 ore, confronto a tempo costante, non falsificabile.
Il difetto non era la credenziale: era il METODO.

Un link dentro un'email non lo apre solo chi clicca. Lo seguono gli antivirus
della posta, i filtri aziendali, i generatori di anteprima, il prefetch del
browser. Tutti fanno GET.

La prova nei dati: lo spot «Thermal forum» risulta approvato 24 secondi dopo
l'invio. Tutti gli altri spot del database vanno da 3 minuti a 25 ore. 24
secondi e' il tempo di consegna di un'email piu' una scansione automatica.

Ora la GET porta a una pagina di conferma che mostra lo spot con le foto, e a
cambiare lo stato e' una POST. Nessuna macchina fa una POST seguendo un link.

Verificato strutturalmente, non solo a occhio: in entrambe le rotte
`approveSpot`/`rejectSpot` compaiono due volte in tutto — la definizione e una
sola chiamata, dentro POST. Dalla GET non esiste alcun percorso che porti alla
modifica.

Regola: prima di mettere un link in un'email, chiedersi «se lo apre una
macchina, cosa succede?». Se la risposta non e' «niente», e' una POST.

Corollario: il token puo' restare la credenziale della POST. Serve proprio a
poter moderare dal telefono senza fare il login — quello che va tolto e' il
potere di decidere alla richiesta che semplicemente GUARDA.

## 2026-08-26 — La regola scritta ieri ha trovato il secondo caso oggi

Corretto al mattino il link email che approvava gli spot con una GET, ho
annotato la regola: «prima di mettere un link in un'email, chiedersi cosa
succede se lo apre una macchina».

Nel pomeriggio, inventariando le 62 rotte API, `/api/admin/events/moderate` e'
saltata fuori subito: stesso schema, stessa email, stessa GET che modificava —
con un token che dura 7 giorni invece di 72 ore.

Senza la regola non l'avrei cercata. E' il terzo caso in tre giorni in cui un
bug corretto ne ha scovati altri della stessa famiglia:

  transition respinta in submit-spot  → altre 2 rotte con lo stesso elenco
  foto pubbliche in spot_photos       → audit RLS di tutte le tabelle
  GET che approva in admin/approve    → GET che modera in events/moderate

Non e' fortuna: e' che i difetti nascono da abitudini, e un'abitudine si ripete
in piu' punti. Trovato uno, la domanda giusta non e' «e' risolto?» ma «dove
altro ho fatto la stessa cosa?».

## 2026-08-26 — Il middleware annullava il mio stesso fix

Spostato il cambio di stato da GET a POST, la pagina di conferma non
funzionava: il middleware esentava dal login admin solo `GET` con token, quindi
la POST veniva fermata prima di arrivare alla rotta — proprio per chi arriva
dall'email senza sessione, cioe' l'unico caso per cui il flusso esiste.

Build verde, tipi puliti, 137 test verdi. Si vedeva solo facendo la POST con
curl e leggendo CHI rispondeva: «Non autorizzato» e' il messaggio del
middleware, non il mio.

Lezione: quando si cambia il metodo HTTP di un'operazione, va controllato tutto
cio' che filtra per metodo — middleware, CORS, cache, rate limit. Il codice
della rotta e' solo l'ultimo anello.

E: leggere il TESTO dell'errore, non solo il codice di stato. Un 401 del
middleware e un 401 della rotta raccontano due storie diverse.

## 2026-08-26 — Cartelle fantasma ricreate da un MCP
`basic-memory` aveva in config un progetto che puntava a una cartella rinominata. Non trovandola la ricreava vuota a ogni avvio: l'utente la cestinava, ricompariva (4 copie nel cestino). Quando una cartella "si ricrea da sola", cercare chi la crea nelle config degli MCP e dei tool, non tra i file.

## 2026-08-26 — L'utente lavora tra un turno e l'altro
Tra due messaggi sono passate 11 ore e Documents era stata riorganizzata a mano: cartelle spostate, sito consolidato in "Chrispy Maps". Il mio lavoro e il suo si sono sovrapposti creando doppioni. Prima di agire su una struttura vista in un turno precedente, ri-verificare lo stato reale.

## 2026-08-26 — La revisione di un altro modello ha trovato quello che non vedevo

Chiusa la falla dei link email (GET che moderavano), ho fatto revisionare il
lavoro a Codex, con un incarico ostile: «non hai scritto tu questo codice, il
tuo compito e' trovarci i buchi».

Ha confermato quello che avevo verificato — nessuna GET modifica piu' nulla,
l'eccezione nel middleware e' stretta, i token non sono intercambiabili grazie
ai prefissi, timingSafeEqual e' usato ovunque.

E ha trovato tre cose che mi erano sfuggite.

**1. Il replay.** Le UPDATE non richiedevano `status = 'pending'`. Quindi un
token di approvazione poteva RIAPPROVARE uno spot gia' rifiutato, e quello di
rifiuto poteva annullare un'approvazione — per 72 ore, e nella stessa email ci
sono entrambi. Sugli eventi il token dura SETTE giorni.

**2. Avevo messo il controllo nel posto sbagliato.** La pagina di conferma
mostra «gia' deciso» e nasconde i bottoni. Ma quella e' l'interfaccia: una POST
diretta la salta. L'unico posto dove un controllo del genere conta e' la query
che scrive.

**3. La scadenza guardava solo un lato.** `if (age > maxHours)` lasciava
passare un timestamp NEL FUTURO (eta' negativa) e uno non numerico (parseInt
da' NaN, e ogni confronto con NaN e' falso). Non falsificabile senza il
segreto, ma la finestra era piu' larga di quanto dichiarasse.

Il punto: **un agente che rilegge il proprio lavoro ha gli stessi punti
ciechi.** Io avevo controllato con cura che nessuna GET modificasse — ero
concentrato li'. Non mi ero chiesto cosa succede se lo stesso token viene usato
due volte, o dopo la decisione opposta.

Un modello diverso non e' piu' bravo. Ha altri punti ciechi, e per questo vede
quello che tu non guardi.

Regola operativa: dopo aver chiuso una falla, farla rileggere a qualcun altro
con l'incarico esplicito di romperla — non di confermarla. E verificare tu le
sue affermazioni prima di agire: sono un input, non una verita'.

## 2026-08-26 — Tre giri di revisione, e ai giri 2 e 3 i bug erano miei

Dopo aver chiuso i link email, tre giri con Codex. Ogni volta ho verificato io
le sue affermazioni leggendo il codice prima di toccare niente: due volte su
tre aveva ragione su tutto, ma il metodo conta piu' del punteggio.

**Giro 1** — trova il replay: le UPDATE non richiedevano `status = 'pending'`,
quindi un token poteva ribaltare una decisione per 72 ore (7 giorni sugli
eventi). E il controllo che avevo messo stava nella PAGINA, non nella query:
una POST diretta lo saltava.

**Giro 2** — trova che la mia correzione era incompleta. Avevo aggiunto
`.eq('status','pending')` alla UPDATE, ma nessuno guardava se avesse toccato
righe. Postgrest non segnala errore quando ne tocca zero: su una corsa il
perdente proseguiva mandando email, notifica e XP, e rispondendo `ok`. Nel caso
peggiore approve e reject in parallelo: uno vince sul database, l'altro manda
comunque l'email opposta.

**Giro 3** — trova due cose che avevo introdotto IO correggendo il giro 2:

1. In `pending-photos` il rifiuto cancellava il file dallo storage PRIMA di
   verificare di poter cancellare la riga. Se nel frattempo la foto era stata
   approvata, restava una riga viva che puntava a un file inesistente: foto
   rotta sul sito. Ordine invertito — prima la riga, poi il file. Se la riga
   non si toglie, il file resta e non si e' rotto niente.
2. La dashboard non gestiva il 409 nuovo: `if (j.ok)` e basta, nessun ramo di
   errore. Prima non capitava mai, dopo la mia modifica si'. Il bottone non
   faceva niente e l'admin non capiva perche'.

Le lezioni vere:

**Una correzione e' una modifica come le altre**, e va revisionata come le
altre. Le mie due peggiori di oggi sono nate mentre chiudevo un buco, non
mentre costruivo una funzione.

**Quando aggiungi un codice di errore nuovo, cerca chi chiama.** Un 409 che
nessuno gestisce e' un fallimento silenzioso, e silenzioso e' peggio di
rumoroso.

**L'ordine delle operazioni irreversibili conta.** Cancellare un file e'
irreversibile, cancellare una riga no. La cosa reversibile va per prima: se
fallisce quella, non hai rotto niente.

**Un vincolo nella query non basta se nessuno guarda l'esito.**
`.eq(...,'pending')` senza `.select()` e senza contare le righe e' un lucchetto
su una porta che nessuno controlla se e' rimasta chiusa.

## 2026-08-26 — La guardia, e perche' arriva solo adesso

Regola del progetto, scritta in tasks/REGOLA.md: **un rider deve sempre poter
aggiungere uno spot**. Tutto il resto e' migliorabile, quello no.

Per tre giorni ho fatto gli stessi controlli a mano — curl sulle route, conteggio
spot, invii di prova su ogni categoria — e ogni volta li ho reinventati. Non
erano scritti da nessuna parte. Se domani lavora Codex, o Christian, o io fra un
mese, quei controlli non esistono.

Ora sono in `scripts/verifica.sh`, dietro `npm run verifica`.

Il punto non e' automatizzare per comodita'. E' che i quattro bug piu' gravi di
questi giorni — categoria respinta, mappa svuotata, foto pubbliche, link che
approvavano da soli — erano TUTTI invisibili a tsc, ESLint, test e build. Sono
usciti da richieste vere a un server vero. Se quella parte resta improvvisata,
resta anche facoltativa.

Una cosa fatta bene: lo script legge le categorie da `lib/constants.ts` invece
di elencarle. Cosi' quando ne aggiungi una, la guardia la prova da sola — che e'
esattamente il caso in cui il bug del 19/08 e' nato.

E l'ho provata rimettendo il bug vero: tolta `street` dall'elenco del server,
build verde e guardia rossa con il nome della categoria e il messaggio esatto.
Ripristinata, verde. Uscita 1 col bug, 0 senza.

**Una guardia che non e' mai stata vista fallire non e' una guardia**, e' una
decorazione che da' fiducia senza meritarla.

## 2026-08-26 — La lentezza non era nel codice, era nei pixel

«Velocizzare il sito» — e per giorni non l'avevo mai misurato. Quando l'ho
fatto, il JavaScript era a posto: 87,9 KB condivisi, /map a 207 KB. Numeri
normali per Next.js, niente da tagliare.

Il peso stava altrove:

  copertina reale       1200 x 1600 px, 274 KB di media
  mostrata nella griglia          130 px di altezza

Si scaricavano 400 KB per disegnarli in 130 pixel. Con venti spot visibili:
5,9 MB per una schermata. Su /scopri, 4,9 MB.

Supabase Storage sa gia' ridimensionare — `/render/image/public/` invece di
`/object/public/` — e serve WebP quando il browser lo accetta. Misurato sulle
stesse venti foto: 5,9 MB → 1,0 MB. L'82%.

Non serviva installare niente ne' cambiare architettura. Serviva chiedere le
foto della taglia giusta.

Due cose imparate:

**Misurare prima di ottimizzare, davvero.** Il mio istinto era guardare il
peso del JavaScript, perche' e' quello che mostra la build. Ma la build non ti
dice quanto pesano le immagini: quelle non sono nel bundle. Il numero che
conta e' quanti byte scarica un telefono per vedere una schermata, e quello si
misura solo scaricandoli.

**Il ridimensionamento va dove la foto e' piccola, non ovunque.** Scheda spot e
lightbox restano a piena risoluzione: una miniatura al posto della foto vera
sarebbe un peggioramento travestito da ottimizzazione. La funzione applica la
regola, il posto dove chiamarla e' una decisione.

E una difensiva: `miniatura()` restituisce l'indirizzo INVARIATO se non
riconosce lo storage. Una miniatura sbagliata su una griglia significa riquadri
vuoti al posto delle foto — peggio di una foto pesante. Sei test proteggono
proprio questo.

---

## 1 settembre 2026 — La casella di posta non e' la fonte di verita'

Domanda semplice: MailerLite manda da solo l'email di benvenuto a chi si
iscrive, oppure va agganciata a mano?

Ho cercato nella posta di Christian. Nessun benvenuto. Ho concluso che
l'automazione non esisteva e ho preventivato venti minuti di lavoro per
agganciare il `WELCOME_HTML` che sta in `/api/admin/send-welcome`.

Sbagliato. Una GET a `connect.mailerlite.com/api/automations` ha mostrato **due
automazioni attive**, agganciate ai gruppi giusti, 18 email gia' consegnate. Il
benvenuto parte da mesi.

Perche' la posta mentiva: Christian e' stato **importato** nelle liste, non si e'
mai iscritto da un form. Il trigger `subscriber_joins_group` non e' mai scattato
per lui. La sua casella era muta per un motivo che non aveva niente a che fare
con la domanda.

**L'assenza di prova in una casella non e' prova di assenza.** Chi riceve vede
solo cio' che gli e' arrivato; chi manda sa cosa e' partito e a chi. Se la
domanda e' «questo sistema manda X?», si chiede al sistema che manda.

Il costo dell'errore sarebbe stato peggiore del tempo perso: agganciare il
`WELCOME_HTML` avrebbe prodotto un **doppio benvenuto** a ogni nuovo iscritto —
uno da Resend e uno da MailerLite. Una riga di codice «mancante» che in realta'
era deliberatamente scollegata.

Corollario che vale per tutto il progetto: quando la fonte primaria e'
interrogabile — un'API, il database, un server vero — le inferenze indirette
sono un'ipotesi da verificare, non una risposta. Vale per la posta come vale per
`npm run build`: nessuno dei due sa cosa fa il sistema in produzione.

Stessa sessione, stessa lezione al contrario: `SECURITY_PRIVACY_AUDIT.md`
segnava «nessun EXIF stripping sulle foto» come rischio aperto, e la privacy
policy dichiarava invece che i metadati vengono rimossi. Una delle due mentiva.
Ha vinto il codice: `lib/image.ts` ricodifica con `sharp` senza `withMetadata()`,
quindi i metadati **cadono davvero**. L'audit era vecchio di due settimane.
Un documento non diventa vero perche' e' scritto bene.

---

## Riconoscere su una forma, agire su un'altra (7 set 2026)

`scripts/brevo-import.mjs` deve tenere fuori dalle liste di invio i 32 contatti di
un gruppo MailerLite fasullo, il cui nome — «Spot Submission, Coaching Call, Corsi,
Prima BMX» — e' fatto delle stesse virgole che separano i gruppi.

La prima versione lo riconosceva con `normKey(resto).indexOf(normKey(ago))`, che
normalizza, e lo rimuoveva con una regex costruita dalla stringa **letterale**. Su
«Spot Submission, Coaching Call...» le due combaciavano e funzionava. Su
«Spot Submission,Coaching Call...», senza spazio, il riconoscimento passava e la
rimozione no: `trovato` restava `false`, il nome veniva spezzato sulle virgole, e i
suoi quattro pezzi combaciavano con quattro liste vere. Nessun errore, nessun log:
meta' della lista distribuita nelle liste da cui parte una campagna.

**Se rilevare e agire non girano sulla stessa rappresentazione, il caso in cui le due
divergono non da' un errore: da' l'esito opposto, in silenzio.** Un `if` che rileva su
A e un corpo che opera su B sono due condizioni diverse travestite da una.

Due corollari, dalla stessa correzione:

- **Il percorso consigliato nella documentazione e' quello da testare per primo.**
  L'artefatto veniva staccato dalla colonna gruppi ma non da `--group`, ed e' proprio
  `--group` che `tasks/brevo-dashboard.md` consiglia. Il caso protetto era quello raro.
- **Un test di regressione che passa anche sul codice rotto non prova niente.** Prima
  di considerare chiusi i tre finding, la versione precedente e' stata rimessa al suo
  posto: 4 test su 9 sono caduti. Senza quel passaggio non si sa se il test guarda il
  bug o qualcos'altro.

Trovato da `/revisione` (Codex, con `-c model="gpt-5.5"`: il `gpt-6-astra` del config
richiede una CLI piu' nuova). Il secondo difetto e' emerso verificando il primo — il
referto va controllato, ma anche seguito dove porta.

## 2026-10-12 — Moderazione spot: resta all'admin

Proposto di pubblicare subito gli spot nuovi con etichetta "da confermare" (modello
iNaturalist). Christian l'ha bocciato: arrivano tante foto scadenti e lui lo vede ogni
giorno dalla coda. Pattern: le idee prese da altri servizi vanno pesate sulla qualita'
reale dei contributi di questa community, che conosce solo lui. Prima di proporre di
togliere un controllo umano, chiedere com'e' la coda oggi.

## Segni sulla mappa: far scegliere a occhio
Tre giri a vuoto sul segno dello spot toccato (pin al posto del puntino, colori invertiti, nero).
**Regola:** toccare un segno non ne cambia icona né colore, lo ingrandisce soltanto. Per scelte di puro gusto, dopo il primo "non mi piace" mostrare le varianti affiancate sulla mappa vera, non un altro tentativo.

## 26/12/2026 · Cambiare lo stile di un comando significa cambiare anche ciò che apre
La barra di ricerca era diventata di vetro, ma toccandola usciva ancora la vecchia schermata nera. Quando si rifà un comando, provare e rifare anche lo stato aperto, attivo e vuoto. La simmetria va guardata a occhio, non solo misurata: colonne uguali con pesi diversi sembrano storte.
