# Chrispy Maps · Direzione di prodotto

## Tipografia piu leggibile: 10 ottobre 2026

Il marchio Chrispy Maps resta invariato. Il testo dell'interfaccia usa Barlow
Medium 500, con campi allo stesso peso ed etichette e comandi Semibold 600.
I nomi degli spot in lista e la maniglia del pannello usano Condensed Bold 700.
Le categorie e gli autori in lista salgono a 13 px; le categorie hanno piu
contrasto. Navigazione mobile a 12 px e peso 600, dentro gli stessi pulsanti.
Il peso 500 e caricato realmente da next/font, senza simulazioni del browser.
Questa indicazione aggiorna i pesi della sezione tipografica precedente;
non cambia logo, font family, cartografia, dimensioni del + o funzionalita.

## Aggiornamento Crock Lab: Aggiungi spot

Su richiesta del proprietario, nella copia Crock Lab viene rimossa la trama
interlacciata da Aggiungi spot, sia su desktop sia su mobile. Il comando mobile
e' circolare, 58 px, con bordo del colore della barra e ombra leggera: emerge
dal bordo superiore mantenendo il callback originale. Il desktop conserva
il pulsante con testo, ora a superficie piena. Questa decisione sostituisce
le precedenti indicazioni sull'interlacciato riportate sotto.
Il collegamento flottante Sessioni/account demo e' rimosso: Sessioni resta
raggiungibile dal menu e dalla barra della sessione attiva.

## Aggiornamento 25 dicembre 2026: scala dei titoli e barra in basso

Prevale sulle indicazioni precedenti, compreso il comando circolare qui sopra.

- Quattro livelli, definiti in `app/globals.css` e usati con `font: var(--type-…)`:
  `--type-page` (Condensed 700, 34 px su telefono e 40 px da 601 px), `--type-sheet`
  (Condensed 700, 24 px: finestre, pannelli, nome del profilo), `--type-section`
  (Barlow 600, 20 px), `--type-item` (Barlow 600, 17 px). Titoli sempre bianchi.
  I nomi degli spot nelle liste restano in Condensed.
- Barra in basso: 60 px, icone da 24 px, etichette 12 px con font di sistema. La
  voce attiva è bianca, con icona piena e tacca arancione da 24×2 px sul bordo.
  Il tassello arancione 48×28 px appartiene solo ad Aggiungi. Profilo è attivo
  solo sul proprio profilo e nelle impostazioni.
- Ogni mappa mostra il credito OpenStreetMap: indirizzo e testo in `lib/map-tiles.ts`.

## Cosa abbiamo osservato

La mappa è già il centro del prodotto. Il sito usa nero/arancione e fotografie pubblicate dai rider. Ricerca, categorie, ostacoli, difficoltà, regioni, raggio e posizione sono già disponibili. Le schede collegano fotografie, autore, accesso, indicazioni, contributi, commenti e valutazioni. L'interfaccia precedente sovrapponeva effetti VHS e testi piccoli a questi contenuti; su desktop la lista occupava il fondo della mappa.

## Una direzione: costruito da chi gira

Il prodotto si chiama RideLokals (prima Chrispy Maps). Conserviamo nero/arancione, cartografia chiara, fotografie e attribuzione alla community. Il marchio tipografico usa Barlow Condensed ExtraBold, con Ride chiaro e Locals arancione, una parola sola. È compatto e leggibile nella testata mobile. Non introduce graffiti, adesivi o immagini artificiali.

La personalità deriva dai posti reali, dai nomi dei rider e da simboli che rappresentano rail, ledge, bank e altri elementi. Le superfici sono piene; separatori e spazio sostituiscono schede annidate e ombre diffuse.

## Mappa desktop

Testata con ricerca, filtri e Aggiungi spot; categorie frequenti nella seconda riga. Lista laterale da 400 px e cartografia nel resto dello schermo. Ogni riga privilegia foto, nome, località, categoria e autore. La selezione apre un'anteprima e centra il marker scelto, arancione e più grande. Gli altri spot sono pin neri col simbolo della categoria, i gruppi cerchi neri col numero, gli spot non più girabili grigi con una croce. Un pulsante arancione «Apri spot» rimane visibile sopra la foto mentre si scorre l’anteprima; anche il nome dello spot è un collegamento alla scheda completa. La foto mantiene l’ingrandimento a schermo intero. Indicazioni e preferiti restano disponibili. Le altre sezioni restano nel menu esistente.

## Mappa mobile

Testata compatta con marchio, ricerca e filtri. Pannello inferiore con una sola maniglia etichettata «Spot in questa zona»: parte ridotto e si apre con tocco, trascinamento o tastiera. Nessun selettore Mappa/Lista/Espandi. I risultati seguono la zona della mappa; i filtri di distanza restano nel pannello Filtri. «Vicino a me» centra la posizione senza applicare un raggio implicito. La selezione lascia una zona di mappa libera sopra la fotografia. La navigazione inferiore conserva le destinazioni esistenti e mette al centro Aggiungi: tasto arancione rettangolare dentro la barra, con etichetta, mai rotondo né sporgente. Il tocco apre subito il modulo spot, senza pannelli intermedi. L'avvio delle sessioni e la vista Live sono stati tolti dal sito. La barra usa il font di sistema (San Francisco su iPhone e Mac), non Barlow. Altezza e posizione tengono conto delle aree sicure del telefono.

## Dettaglio spot

Desktop a due colonne: foto a sinistra, caratteristiche e azioni a destra. Mobile in sequenza: foto, nome/località, ostacoli, autore, informazioni disponibili, indicazioni e contributi. Valutazioni e commenti restano secondari. Le immagini sono mostrate senza tagliare gli ostacoli; Street View è dichiarato. Lo stato compare solo quando è una notizia (bustato o demolito), sotto il nome; uno spot a posto non porta etichette. Indicazioni è l'azione principale, Street View e Condividi stanno sotto, le segnalazioni nella sezione «Ci sei stato?». Nessun valore di distanza o valutazione viene inventato: le distanze compaiono solo con un'origine nota e sono indicate come distanza in linea d'aria.

## Regole del sistema

- Colori: antracite caldo per le superfici, bianco caldo per il testo; arancione Chrispy #ff6a00 per azioni principali, selezione e focus. Cartografia chiara con tono caldo ispirato al VHS originale: seppia 28%, saturazione 0,85 e contrasto 1, così il fondo resta indietro e si vedono gli spot. La correzione riguarda solo le tessere, mai marker, controlli o foto, e non si applica alla mappa scura. Nessuna scanline, sfocatura o animazione decorativa. Colori di stato solo quando indicano dati reali.
- Tipografia: famiglia Barlow per dare continuità al prodotto. Barlow Condensed 800 per il marchio, scritto solo «Lokals» nel logo, bianco con la sola «k» arancione (RideLokals è il nome completo nei testi, su Google e nelle email); Condensed 600 per i nomi degli spot e 700 per i titoli. Barlow normale 400/600/700 per comandi, località, descrizioni e moduli. Nomi in lista 1,25 rem, in Scopri 1,75 rem; titolo scheda 2,125 rem su telefono e 2,5 rem su desktop. Il condensato rimane nei nomi e nei titoli, mai in dati e campi piccoli. Maiuscole originali dei contenuti; nessuna trasformazione in slogan. Font serviti dal sito tramite next/font, con fallback corretto nelle metriche e font-display swap.
- Icone: contorno coerente, 18–24 px; simboli distinti per categoria e ostacolo, con etichetta testuale nei controlli. I marker non dipendono solo dal colore.
- Spazi: passi di 4/8 px, margini principali 16/20/24 px. Raggi generalmente 4–8 px; separatori sottili. Nessuna ombra sistematica.
- Interazioni: obiettivi principali di almeno 44 px, focus visibile, dialoghi ricerca/filtri/menu/accesso gestibili da tastiera. Animazioni brevi e solo funzionali; rispetto della preferenza di movimento ridotto.
- Marker: gruppi numerici ad alto contrasto, raggruppamento anche tra celle adiacenti per evitare sovrapposizioni, singoli con simbolo di categoria. Segni piccoli e puliti: pin 30 px, gruppi 26–34 px, contorno sottile; l'area da toccare resta 44 px. Pin e gruppi neri con segno e filo chiari; lo spot selezionato è arancione e più grande (40 px).
- Contenuti: italiano diretto, dati effettivamente disponibili, fotografie della community. XP e classifiche rimangono nelle sezioni esistenti.

## Perimetro

Il redesign modifica presentazione e interazioni di mappa, navigazione, scheda e accesso/contributo. Mantiene API, database, slug, collegamenti, autenticazione e invio esistenti. Nessuna pubblicazione sul sito live e nessuna scrittura ai dati della community durante la verifica.

## Dettaglio del pulsante Aggiungi spot

Su richiesta del proprietario, il pulsante Aggiungi spot conserva una trama interlacciata statica: una riga sottile ogni 4 px, dietro a testo e icona. Si applica al pulsante desktop, senza animazione né estensione agli altri controlli.

## Continuità dell’esplorazione

La chiusura della ricerca annulla solo la modifica in corso: il filtro applicato resta finché si usa Cancella o Tutti gli spot. I risultati remoti arrivati in ritardo non possono sostituire quelli della query corrente.

Risultati torna alla vista geografica e al punto della lista precedenti all’anteprima. Nella stessa scheda, aprendo la pagina di uno spot e tornando alla mappa si recuperano filtri, selezione, inquadratura, altezza del pannello e scorrimento. Questa memoria di sessione scade dopo due ore; non memorizza credenziali, fotografie o il profilo del rider.

Aggiungi spot si apre a tutti: posizione, foto e dettagli si compilano senza account. L’accesso arriva solo su Invia spot, e dopo l’accesso lo spot parte da solo. La bozza dell’ospite resta sul dispositivo e passa all’account con cui si accede.

## Pulsanti con carattere

I comandi principali recuperano una presenza fisica: angoli da 3 px, bordo inferiore netto e pressione verticale di 2 px. L’interlacciato resta solo su Aggiungi spot. Filtri passa a superficie arancione quando attivo. La maniglia del pannello mobile è un unico pulsante largo quanto il pannello, alto almeno 60 px, con titolo e numero sulla stessa riga e freccia che indica apertura o chiusura. Nessun nuovo effetto continuo.

## Affidabilità dei percorsi principali

Da computer il clic su un marker apre la stessa anteprima della lista. Sul telefono il tocco mostra una scheda bassa sopra la barra (foto, categoria, nome, luogo, cuore, chiudi): la mappa resta visibile e un tocco sulla scheda apre la pagina dello spot. Col mouse, il passaggio su un pin mostra foto, nome e categoria; su un gruppo, fino a tre foto e il numero di spot. Nell'anteprima la foto riempie il riquadro 4:3 e si apre intera con un tocco. Una ricerca esplicita per nome apre sempre lo spot scelto e segnala la rimozione dei filtri precedenti. Scegliere una città sostituisce zona e testo della ricerca, mantenendo le preferenze sul tipo di spot; il movimento della mappa non viene sovrascritto da un secondo riposizionamento automatico.

La ricerca di una città inquadra il centro e gli spot corrispondenti ai filtri presenti entro la zona locale, con margini per il pannello. In assenza di spot resta una vista geografica della città. Il precaricamento foto viene invalidato a ogni cambio di selezione o chiusura: soltanto una corrispondenza completa e ordinata File→URL può sostituire i file nell’invio. Errori parziali offrono riprova, mantenendo il percorso multipart esistente.

## Proposte di session e messaggi

Il nuovo percorso mantiene il nero/arancione e i pulsanti con bordo inferiore netto. Su desktop elenco inviti a sinistra, proposta o conversazione a destra. Su telefono si vede una schermata alla volta, con ritorno a Messaggi e campo di scrittura ancorato al fondo della finestra visibile.

La gerarchia è persona, spot, giorno e risposta. Lo spot resta un collegamento esplicito. Prima dell’accettazione sono disponibili solo risposta e gestione dell’invito; dopo appare la chat. Ricerca rider e spot usa dati esistenti. Il fuso orario è esplicito; nessun dato di distanza o presenza viene dedotto da un invito accettato.

Stati e selezioni hanno testo oltre al colore. Controlli principali da almeno 44 px, testo dei campi da 16 px, focus visibile, aggiornamenti sospesi a pagina nascosta. Blocco e segnalazione vivono in Opzioni; i rider possono essere sbloccati anche dalle preferenze. La segnalazione condivide con i moderatori una copia dell’invito e degli ultimi 20 messaggi, dichiarandolo prima dell’invio.

## Scopri, salvati e fiducia

Scopri riusa marchio, superfici e pulsanti della mappa. Fotografie 3:2, griglia di tre colonne da 960 px e quattro da 1440 px; su mobile una colonna. I primi 24 spot seguono l’ordine dichiarato (più recenti o nome); Carica altri mantiene il controllo al rider. Filtri per paese dai dati presenti e regioni italiane secondarie. Mostra sulla mappa apre lo spot corrispondente, senza ricerca da ripetere.

Prima di partire è un elenco con separatori vicino alle indicazioni, composto solo dai campi disponibili. Le foto mostrano credito, fonte e data di caricamento, distinta dalla data dello scatto. Lo storico mostra segnalazioni reali attribuite a username pubblici. La recenza usa unità complete, in entrambe le lingue.

I preferiti sono una scelta reversibile, con Annulla sulla pagina salvati. Un errore di rete ripristina lo stato confermato e resta visibile. I vecchi salvataggi di provenienza incerta si recuperano con scelta esplicita, senza assegnarli automaticamente a un account.

### Pagine legali e segnalazioni (25 dicembre 2026)

- `/termini` e `/segnala` usano `SecondaryPage`, testo a 65 caratteri per riga, campi di `SubmitSheet`.
- Il link «Segnala questa pagina» sta sotto le foto dello spot, in grigio: utile ma non in concorrenza con le azioni principali.
- Copertine di post ed eventi: solo foto caricate, mai link esterni.
- Ogni rifiuto o rimozione in admin chiede un motivo scritto, che arriva per email a chi ha pubblicato.
