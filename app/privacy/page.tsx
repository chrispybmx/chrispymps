import type { Metadata } from 'next';
import Link from 'next/link';
import AnalyticsPreferences from '@/components/AnalyticsPreferences';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'Informativa sulla privacy ai sensi dell\'Art. 13 GDPR per RideLokals (maps.chrispybmx.com). Titolare: Christian Ceresato.',
  alternates: { canonical: 'https://maps.chrispybmx.com/privacy' },
  openGraph: {
    title: 'Privacy Policy | RideLokals',
    description:
      'Informativa sulla privacy ai sensi dell\'Art. 13 Regolamento UE 2016/679 (GDPR).',
    url: 'https://maps.chrispybmx.com/privacy',
    siteName: 'RideLokals',
    locale: 'it_IT',
    type: 'website',
    images: [{ url: '/opengraph-image', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Privacy Policy | RideLokals',
    description:
      'Informativa sulla privacy ai sensi dell\'Art. 13 Regolamento UE 2016/679 (GDPR).',
  },
};

/* ------------------------------------------------------------------ */
/*  Stili inline — coerenti con il design system dell'app              */
/* ------------------------------------------------------------------ */

const styles = {
  page: {
    background: 'var(--black)',
    minHeight: '100dvh',
    paddingTop: 'var(--topbar-height)',
    paddingBottom: 'calc(var(--strip-height) + 60px)',
  } as React.CSSProperties,

  container: {
    maxWidth: 640,
    margin: '0 auto',
    padding: '32px 20px 0',
  } as React.CSSProperties,

  backLink: {
    color: 'var(--orange)',
    fontFamily: 'var(--font-mono)',
    fontSize: 14,
    textDecoration: 'none',
  } as React.CSSProperties,

  h1: {
    font: 'var(--type-page)', letterSpacing: '-.01em',
    color: 'var(--bone)',
    margin: '24px 0 8px',
  } as React.CSSProperties,

  subtitle: {
    fontFamily: 'var(--font-display)',
    fontSize: 15,
    color: 'var(--gray-400)',
    marginBottom: 32,
    lineHeight: 1.5,
  } as React.CSSProperties,

  section: {
    background: 'var(--gray-800)',
    borderRadius: 8,
    padding: '24px 24px 20px',
    marginBottom: 20,
  } as React.CSSProperties,

  h2: {
    font: 'var(--type-section)',
    color: 'var(--bone)',
    marginBottom: 14,
  } as React.CSSProperties,

  h3: {
    font: 'var(--type-item)',
    color: 'var(--bone)',
    marginTop: 18,
    marginBottom: 8,
  } as React.CSSProperties,

  p: {
    color: 'var(--bone)',
    fontFamily: 'var(--font-display)',
    fontSize: 15,
    lineHeight: 1.7,
    marginBottom: 10,
  } as React.CSSProperties,

  ul: {
    color: 'var(--bone)',
    fontFamily: 'var(--font-display)',
    fontSize: 15,
    lineHeight: 1.7,
    marginBottom: 10,
    paddingLeft: 20,
  } as React.CSSProperties,

  li: {
    marginBottom: 6,
  } as React.CSSProperties,

  link: {
    color: 'var(--orange)',
    textDecoration: 'underline',
    textUnderlineOffset: 2,
  } as React.CSSProperties,

  label: {
    color: 'var(--gray-400)',
    fontFamily: 'var(--font-display)',
    fontSize: 13,
    lineHeight: 1.5,
  } as React.CSSProperties,

  tableWrap: {
    overflowX: 'auto' as const,
    WebkitOverflowScrolling: 'touch' as const,
    marginBottom: 10,
  } as React.CSSProperties,

  table: {
    width: '100%',
    borderCollapse: 'collapse' as const,
    fontFamily: 'var(--font-display)',
    fontSize: 14,
    lineHeight: 1.5,
  } as React.CSSProperties,

  th: {
    background: 'var(--gray-700)',
    color: 'var(--orange)',
    fontFamily: 'var(--font-mono)',
    fontSize: 13,
    fontWeight: 400,
    textAlign: 'left' as const,
    padding: '10px 12px',
    whiteSpace: 'nowrap' as const,
    borderBottom: '1px solid var(--gray-600)',
  } as React.CSSProperties,

  td: {
    color: 'var(--bone)',
    padding: '10px 12px',
    borderBottom: '1px solid var(--gray-700)',
    verticalAlign: 'top' as const,
  } as React.CSSProperties,

  tdSecondary: {
    color: 'var(--gray-400)',
    padding: '10px 12px',
    borderBottom: '1px solid var(--gray-700)',
    verticalAlign: 'top' as const,
    fontSize: 13,
  } as React.CSSProperties,

  code: {
    fontFamily: 'var(--font-mono)',
    fontSize: 13,
    color: 'var(--orange)',
    background: 'var(--gray-700)',
    padding: '2px 6px',
    borderRadius: 4,
  } as React.CSSProperties,

  divider: {
    border: 'none',
    borderTop: '1px solid var(--gray-600)',
    margin: '32px 0',
  } as React.CSSProperties,
};

/* ------------------------------------------------------------------ */
/*  Tabella dati: righe                                                */
/* ------------------------------------------------------------------ */

const dataRows = [
  {
    trattamento: 'Registrazione account',
    dati: 'Email, username, credenziali gestite da Supabase Auth, data di nascita dichiarata; dati facoltativi del profilo rider (Paese di residenza, regione, discipline, esperienza e setup)',
    base: 'Art. 6(1)(b): esecuzione contratto',
    durata: 'Fino alla cancellazione dell’account, salvo conservazioni necessarie per obblighi di legge o tutela dei diritti',
  },
  {
    trattamento: 'Invio spot',
    dati: '@username, coordinate GPS dello spot, città e paese, foto (metadati EXIF/GPS rimossi automaticamente al caricamento), descrizione',
    base: 'Art. 6(1)(b): esecuzione contratto',
    durata: 'Durata pubblicazione dello spot',
  },
  {
    trattamento: 'Commenti, voti, mi piace e segnalazioni sullo stato',
    dati: '@username, testo o voto, spot e data. Commenti, eventi, post e foto sono pubblici',
    base: 'Art. 6(1)(b): esecuzione contratto',
    durata: 'Fino alla cancellazione dell’account; i commenti restano senza nome dell’autore',
  },
  {
    trattamento: 'Spot salvati',
    dati: 'Elenco degli spot salvati, visibile solo a te',
    base: 'Art. 6(1)(b): esecuzione contratto',
    durata: 'Fino alla rimozione o alla cancellazione dell’account',
  },
  {
    trattamento: 'Segnalazioni di contenuti',
    dati: 'Pagina segnalata, motivo, dettagli e, se li lasci, nome ed email',
    base: 'Art. 6(1)(c) e (f): obblighi di legge e legittimo interesse a tenere pulita la mappa',
    durata: 'Per il tempo necessario a gestire la segnalazione',
  },
  {
    trattamento: 'Comunicazioni di servizio',
    dati: 'Email, username (benvenuto, regolamento d’uso, avvisi account, tramite MailerLite)',
    base: 'Art. 6(1)(b): esecuzione contratto',
    durata: 'Durata account',
  },
  {
    trattamento: 'Newsletter',
    dati: 'Email, username',
    base: 'Art. 6(1)(a): consenso',
    durata: 'Fino a revoca del consenso',
  },
  {
    trattamento: 'Geolocalizzazione',
    dati: 'Coordinate GPS del dispositivo. Quando aggiungi uno spot, anche quelle contenute nella foto: le legge il tuo telefono e diventano la posizione dello spot solo se le confermi',
    base: 'Art. 6(1)(a): consenso',
    durata: 'Non conservato server-side',
  },
  {
    trattamento: 'Spot Radar',
    dati: 'Coordinate periodiche del dispositivo',
    base: 'Art. 6(1)(a): consenso',
    durata: 'Solo client-side (localStorage)',
  },
  {
    trattamento: 'Email di moderazione',
    dati: 'Email utente, contenuto rifiutato o rimosso e motivo',
    base: 'Art. 6(1)(b) e (c): esecuzione contratto e obblighi di legge',
    durata: 'Durata account',
  },
  {
    trattamento: 'Cookie tecnici',
    dati: 'Dati di sessione',
    base: 'Art. 6(1)(f): legittimo interesse',
    durata: 'Secondo i tempi indicati nella sezione cookie',
  },
  {
    trattamento: 'Sessioni personali',
    dati: 'Account, spot scelto, inizio, fine, stato, fonte manuale e valutazione facoltativa della sessione',
    base: 'Art. 6(1)(b): servizio richiesto dall’utente',
    durata: 'Fino alla cancellazione della sessione o dell’account; identificativi tecnici anti-duplicazione fino alla cancellazione dell’account',
  },
  {
    trattamento: 'Presenza condivisa allo spot',
    dati: 'Associazione temporanea tra sessione e spot, scelta di visibilità e scadenza',
    base: 'Art. 6(1)(a): consenso facoltativo',
    durata: 'Visibilità per due ore, salvo rinnovo esplicito; revocabile subito',
  },
];

/* ------------------------------------------------------------------ */
/*  Componente pagina                                                  */
/* ------------------------------------------------------------------ */

export default function PrivacyPage() {
  return (
    <main style={styles.page}>
      <div style={styles.container}>
        {/* Back link */}
        <Link href="/" style={styles.backLink}>
          ← Torna alla mappa
        </Link>

        {/* Title */}
        <h1 style={styles.h1}>Privacy policy</h1>
        <p style={styles.subtitle}>
          Informativa sul trattamento dei dati personali ai sensi dell&apos;Art. 13
          del Regolamento UE 2016/679 (GDPR)
        </p>

        {/* -------------------------------------------------------- */}
        {/*  1. Titolare del trattamento                              */}
        {/* -------------------------------------------------------- */}
        <section style={styles.section}>
          <h2 style={styles.h2}>1. Titolare del trattamento</h2>
          <p style={styles.p}>
            Il titolare del trattamento dei dati personali è:
          </p>
          <p style={{ ...styles.p, fontWeight: 600 }}>
            Christian Ceresato
          </p>
          <p style={styles.p}>
            Email:{' '}
            <a href="mailto:christian.ceresato@gmail.com" style={styles.link}>
              christian.ceresato@gmail.com
            </a>
          </p>
          <p style={styles.p}>
            Sito:{' '}
            <a href="https://maps.chrispybmx.com" style={styles.link}>
              maps.chrispybmx.com
            </a>{' '}
            (di seguito &quot;RideLokals&quot; o &quot;il Servizio&quot;)
          </p>
        </section>

        {/* -------------------------------------------------------- */}
        {/*  2. Dati raccolti e finalità                              */}
        {/* -------------------------------------------------------- */}
        <section style={styles.section}>
          <h2 style={styles.h2}>2. Dati raccolti e finalità</h2>
          <p style={styles.p}>
            RideLokals raccoglie e tratta i seguenti dati personali per le
            finalità indicate, con le relative basi giuridiche e periodi di
            conservazione:
          </p>

          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Trattamento</th>
                  <th style={styles.th}>Dati raccolti</th>
                  <th style={styles.th}>Base giuridica</th>
                  <th style={styles.th}>Conservazione</th>
                </tr>
              </thead>
              <tbody>
                {dataRows.map((row) => (
                  <tr key={row.trattamento}>
                    <td style={{ ...styles.td, fontWeight: 600, whiteSpace: 'nowrap' as const }}>
                      {row.trattamento}
                    </td>
                    <td style={styles.td}>{row.dati}</td>
                    <td style={styles.tdSecondary}>{row.base}</td>
                    <td style={styles.tdSecondary}>{row.durata}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* -------------------------------------------------------- */}
        <section id="account" style={styles.section}>
          <h2 style={styles.h2}>Account e preferenze del rider</h2>
          <p style={styles.p}>Il modulo di registrazione chiede la data di nascita dichiarata; Paese di residenza, sport praticati e regione sono facoltativi. La data serve ad applicare le soglie previste dal servizio; non costituisce una verifica documentale dell’età. Il Paese indica il contesto territoriale dell’account, non la posizione GPS. Questi dati sono conservati separatamente dal profilo pubblico; puoi modificare o rimuovere sport e Paese dalle impostazioni.</p>
          <p style={styles.p}>La conferma email dimostra l’accesso alla casella, non l’identità o l’età della persona. Registriamo l’indirizzo confermato e il momento della verifica. Creare un account o indicare gli sport non autorizza automaticamente newsletter, pubblicità, cessione dei dati o presenza Community.</p>
        </section>

        <section id="sessioni" style={styles.section}>
          <h2 style={styles.h2}>Sessioni e presenza negli spot</h2>
          <p style={styles.p}>Avviare una sessione registra il tempo trascorso presso lo spot scelto, non il movimento effettivo. Non misuriamo distanza, calorie o tempo di riding. Lo storico e la valutazione facoltativa con le faccine restano privati. I totali sono privati inizialmente: dal tuo profilo puoi scegliere separatamente di mostrare tempo complessivo e numero di sessioni concluse, anche a chi non ha un account. I totali pubblici si aggiornano una volta al giorno, con le sessioni concluse fino al giorno prima, e il tempo è arrotondato all’ora intera. Non vengono condivisi spot, date, singole durate o sessioni in corso. Disattivando la scelta i totali non sono più restituiti dal server; una pagina già aperta li aggiorna al prossimo controllo. La scelta è indipendente dalla presenza Community.</p>
          <p style={styles.p}>La scelta iniziale è “Solo io”. Dove disponibile, “Community” richiede una scelta separata e contribuisce al conteggio delle presenze segnalate nello spot. Nella fase attuale la condivisione e la lettura dei conteggi sono limitate agli account autorizzati al test. Non è una presenza GPS verificata: non pubblichiamo coordinate personali, tragitti o cronologia degli spostamenti.</p>
          <p style={styles.p}>La presenza condivisa scade dopo due ore, salvo rinnovo esplicito. Puoi nasconderla subito senza cancellare la sessione. Alla scadenza il timer si ferma e propone la fine da confermare: le sessioni da confermare non entrano nei totali. Puoi correggere la fine o eliminare la sessione dallo storico personale.</p>
          <p style={styles.p}>I dati sono gestiti tramite Supabase e Vercel per fornire questa funzione, non per pubblicità o addestramento AI. La cancellazione di uno spot interrompe le sessioni aperte e conserva nello storico personale il tempo registrato con la dicitura “Spot eliminato”. Gli identificativi tecnici usati per evitare duplicazioni non ripubblicano le sessioni eliminate e vengono rimossi con l’account.</p>
        </section>

        <section id="newsletter" style={styles.section}>
          <h2 style={styles.h2}>Newsletter e comunicazioni di servizio</h2>
          <p style={styles.p}>La newsletter BMX è facoltativa ed è riservata a chi ha almeno 16 anni, per scelta del progetto. Creare un account o aggiungere uno spot non equivale a iscriversi alla newsletter. Le email necessarie alla gestione dell’account e dei contributi hanno una finalità distinta.</p>
          <p style={styles.p}>Puoi disiscriverti dal link presente nelle newsletter. MailerLite gestisce le liste e le automazioni. Le automazioni attualmente configurate su MailerLite rilevano le aperture delle email; questi dati sono distinti dai contatori di utilizzo della mappa. Puoi chiedere informazioni e revocare il consenso anche scrivendo al titolare.</p>
          {process.env.NEWSLETTER_CONSENT_ENABLED === 'true' && <>
            <p style={styles.p}>Le iscrizioni dai moduli pubblici richiedono una conferma via email entro 24 ore. La sola apertura del link non iscrive: occorre premere il pulsante di conferma. Dal profilo puoi gestire l’iscrizione associata al tuo indirizzo verificato.</p>
            <p style={styles.p}>Conserviamo indirizzo email, scelta, momento, origine e versione del testo di consenso. Il trattamento per l’invio della newsletter si basa sul consenso (art. 6, par. 1, lett. a GDPR). La prova delle scelte è conservata durante l’iscrizione e fino a 24 mesi dalla revoca, per documentare e gestire correttamente il consenso e tutelare i diritti del titolare e dell’interessato (art. 6, par. 1, lett. f). Le richieste non confermate scadono dopo 24 ore e sono eliminate dalla pulizia programmata. I ritentativi tecnici di sincronizzazione restano aperti finché la scelta non è applicata; gli errori persistenti richiedono intervento.</p>
            <p style={styles.p}>Se MailerLite non risponde, mostriamo che la modifica è in attesa. La revoca viene registrata subito e ritentata; eventuali email già in invio potrebbero ancora arrivare. Le email di conferma dell’iscrizione sono inviate tramite Resend.</p>
          </>}
        </section>
        <section id="statistiche" style={styles.section}>
          <h2 style={styles.h2}>Statistiche di utilizzo della mappa</h2>
          <p style={styles.p}>Contiamo le visite con Vercel Web Analytics, in forma aggregata e senza cookie né memoria locale del browser, per capire quali pagine e quali post portano rider sulla mappa. I contatori di utilizzo, quando attivi, seguono la stessa regola. Puoi disattivare entrambi su questo dispositivo qui sotto; la pagina si ricarica per interrompere anche lo script già avviato. Il rifiuto resta salvato solo su questo dispositivo e non scade. Rispettiamo anche Do Not Track e Global Privacy Control.</p>
          <p style={styles.p}>Escludiamo dalle statistiche delle visite profili, messaggi, preferiti, pagine di autenticazione, amministrazione e sessioni. Dagli indirizzi rimuoviamo frammenti e parametri, tranne i cinque parametri di campagna UTM (utm_source, utm_medium, utm_campaign, utm_content, utm_term) che mettiamo nei link dei nostri post. Non usiamo session replay. Le statistiche non servono a pubblicità né ad addestrare AI, e non usano le sessioni. I normali log tecnici dell&apos;hosting restano distinti da queste statistiche.</p>
          <AnalyticsPreferences />
          {process.env.PRODUCT_METRICS_ENABLED === 'true' ? <p style={styles.p}>Contiamo ricerche confermate, aperture delle schede, clic sulle indicazioni e aperture e invii del modulo aggiungi spot. I contatori sono raggruppati per giorno e sezione, senza testo cercato, coordinate, email o identificatori dei rider. Non colleghiamo le azioni tra loro e non usiamo cookie analitici. I contatori sono conservati per 90 giorni per migliorare il servizio. Le normali richieste HTTP possono essere trattate nei log tecnici dei fornitori.</p> : <p style={styles.p}>La nuova raccolta dei contatori di utilizzo della mappa è disattivata. La precedente telemetria dei tentativi di registrazione è stata ritirata; l’eventuale storico e i log tecnici restano soggetti alle richieste di accesso e cancellazione e alla gestione della conservazione da parte del titolare.</p>}
        </section>

        {/*  3. Destinatari e sub-responsabili                        */}
        {/* -------------------------------------------------------- */}
        <section style={styles.section}>
          <h2 style={styles.h2}>3. Destinatari e fornitori</h2>
          <p style={styles.p}>
            I dati personali possono essere comunicati ai seguenti fornitori
            terzi coinvolti nel servizio. Il loro ruolo dipende dal trattamento e dagli accordi applicabili:
          </p>
          <ul style={styles.ul}>
            <li style={styles.li}>
              <strong>Supabase Inc.</strong> (USA): database, autenticazione,
              storage
            </li>
            <li style={styles.li}>
              <strong>Vercel Inc.</strong> (USA): hosting, CDN e statistiche aggregate delle visite (Web Analytics, senza cookie)
            </li>
            <li style={styles.li}>
              <strong>Resend Inc.</strong> (USA): invio email transazionali
              (moderazione, reset password)
            </li>
            <li style={styles.li}>
              <strong>MailerLite UAB</strong> (Lituania): invio newsletter e
              comunicazioni di servizio relative all&apos;account
            </li>
            <li style={styles.li}>
              <strong>OpenStreetMap Foundation</strong> (Regno Unito): servizio
              di geocoding Nominatim: quando cerchi un luogo o selezioni una
              posizione, le relative coordinate vengono inviate a
              nominatim.openstreetmap.org per ottenere il nome di città e paese.
              Fornisce inoltre parte delle mappe di sfondo (tile.openstreetmap.org).
              Nessun dato identificativo (email, username) viene trasmesso.
            </li>
            <li style={styles.li}>
              <strong>CARTO</strong> (CARTO Inc., USA): mappe di sfondo
              (basemaps.cartocdn.com). Il tuo browser richiede a CARTO i riquadri
              della mappa che stai guardando: nella richiesta viaggiano
              l&apos;indirizzo IP e, implicitamente, l&apos;area geografica
              inquadrata. Nessun dato del tuo account viene trasmesso.
            </li>
            <li style={styles.li}>
              <strong>Brevo</strong>: fornitore email alternativo previsto dal codice,
              utilizzato solo se configurato dal gestore. La configurazione può
              prevedere anche una copia verso questo fornitore.
            </li>
            <li style={styles.li}>
              <strong>Upstash</strong>: limiti tecnici delle richieste, quando
              configurato; non è un sistema di session replay.
            </li>
            <li style={styles.li}>
              <strong>YouTube</strong> (Google Ireland Limited, Irlanda): video
              incorporati nelle pagine delle notizie e, quando presente, nella
              scheda di uno spot. Usiamo il dominio youtube-nocookie.com, che non
              installa cookie di profilazione finché non avvii il video; al
              caricamento del riquadro l&apos;indirizzo IP raggiunge comunque
              Google.
            </li>
          </ul>
          <p style={styles.p}>
            I dati non vengono venduti, ceduti o diffusi a terzi per finalità
            di marketing.
          </p>
        </section>

        {/* -------------------------------------------------------- */}
        {/*  4. Trasferimenti extra-UE                                */}
        {/* -------------------------------------------------------- */}
        <section style={styles.section}>
          <h2 style={styles.h2}>4. Trasferimenti extra UE</h2>
          <p style={styles.p}>
            Alcuni sub-responsabili hanno sede negli Stati Uniti. I trasferimenti
            di dati personali verso gli USA avvengono sulla base di garanzie
            adeguate, in conformità al Capo V del GDPR:
          </p>
          <ul style={styles.ul}>
            <li style={styles.li}>
              <strong>EU-US Data Privacy Framework</strong> (decisione di
              adeguatezza della Commissione Europea del 10 luglio 2023), ove il
              provider aderisca al DPF;
            </li>
            <li style={styles.li}>
              <strong>Clausole Contrattuali Standard (SCC)</strong> adottate
              dalla Commissione Europea ai sensi dell&apos;Art. 46(2)(c) GDPR, negli
              altri casi.
            </li>
          </ul>
        </section>

        {/* -------------------------------------------------------- */}
        {/*  5. Diritti dell'interessato                              */}
        {/* -------------------------------------------------------- */}
        <section style={styles.section}>
          <h2 style={styles.h2}>5. Diritti dell&apos;interessato</h2>
          <p style={styles.p}>
            In qualità di interessato, hai il diritto di:
          </p>
          <ul style={styles.ul}>
            <li style={styles.li}>
              <strong>Accesso</strong> (Art. 15): ottenere conferma
              dell&apos;esistenza di un trattamento e accedere ai tuoi dati
            </li>
            <li style={styles.li}>
              <strong>Rettifica</strong> (Art. 16): correggere dati inesatti o
              incompleti
            </li>
            <li style={styles.li}>
              <strong>Cancellazione</strong> (Art. 17): richiedere la
              cancellazione dei tuoi dati (&quot;diritto all&apos;oblio&quot;)
            </li>
            <li style={styles.li}>
              <strong>Limitazione</strong> (Art. 18): limitare il trattamento
              in determinate circostanze
            </li>
            <li style={styles.li}>
              <strong>Portabilità</strong> (Art. 20): ricevere i tuoi dati in
              formato strutturato e leggibile da dispositivo automatico
            </li>
            <li style={styles.li}>
              <strong>Opposizione</strong> (Art. 21): opporti al trattamento
              basato su legittimo interesse
            </li>
          </ul>
          <p style={styles.p}>
            In <a href="/impostazioni/privacy" style={styles.link}>Privacy e dati</a> puoi gestire le preferenze
            e scaricare account, profilo, preferenze rider, sessioni e spot salvati.
            Il download non comprende tutti i dati trattati: per foto, commenti, messaggi,
            newsletter, log o altre richieste, scrivi a:{' '}
            <a href="mailto:christian.ceresato@gmail.com" style={styles.link}>
              christian.ceresato@gmail.com
            </a>
          </p>
          <p style={styles.p}>
            La cancellazione dell’account scollega i contributi pubblici ma non rimuove
            automaticamente foto e testi già pubblicati. Togliere il nome dell’autore
            non rende anonimi eventuali volti o informazioni personali nel contenuto.
            Puoi richiederne la rimozione al contatto sopra, anche dopo la cancellazione.
          </p>
          <p style={styles.label}>
            Il titolare risponde entro 30 giorni dalla ricezione della richiesta,
            prorogabili di ulteriori 60 giorni in caso di complessità, con
            comunicazione motivata.
          </p>
        </section>

        {/* -------------------------------------------------------- */}
        {/*  6. Reclamo al Garante                                    */}
        {/* -------------------------------------------------------- */}
        <section style={styles.section}>
          <h2 style={styles.h2}>6. Reclamo al Garante</h2>
          <p style={styles.p}>
            Se ritieni che il trattamento dei tuoi dati personali violi il GDPR,
            hai diritto di proporre reclamo all&apos;autorità di controllo competente:
          </p>
          <p style={{ ...styles.p, fontWeight: 600 }}>
            Garante per la protezione dei dati personali
          </p>
          <p style={styles.p}>
            Piazza Venezia 11, 00187 Roma
          </p>
          <p style={styles.p}>
            Sito web:{' '}
            <a
              href="https://www.gpdp.it"
              target="_blank"
              rel="noopener noreferrer"
              style={styles.link}
            >
              www.gpdp.it
            </a>
          </p>
        </section>

        {/* -------------------------------------------------------- */}
        {/*  7. Minori                                                */}
        {/* -------------------------------------------------------- */}
        <section style={styles.section}>
          <h2 style={styles.h2}>7. Minori</h2>
          <p style={styles.p}>
            Il Servizio è riservato a utenti di almeno{' '}
            <strong>14 anni di età</strong>, in conformità all&apos;Art. 2-quinquies
            del D.lgs. 196/2003 (Codice Privacy), come modificato dal D.lgs.
            101/2018.
          </p>
          <p style={styles.p}>
            Il titolare non raccoglie consapevolmente dati personali di soggetti
            di età inferiore ai 14 anni. Qualora venisse a conoscenza di tale
            circostanza, provvederà alla cancellazione immediata dei dati.
          </p>
        </section>

        {/* -------------------------------------------------------- */}
        {/*  8. Cookie e tecnologie locali                            */}
        {/* -------------------------------------------------------- */}
        <section id="cookie" style={styles.section}>
          <h2 style={styles.h2}>8. Cookie e tecnologie locali</h2>
          <p style={styles.p}>
            RideLokals utilizza esclusivamente{' '}
            <strong>cookie tecnici e necessari</strong> per il funzionamento del
            servizio. Non vengono utilizzati cookie di profilazione, tracciamento
            o di terze parti a fini pubblicitari. Le statistiche delle visite
            (Vercel Web Analytics) non usano cookie né memoria locale del browser.
          </p>

          <h3 style={styles.h3}>Cookie utilizzati</h3>
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Nome</th>
                  <th style={styles.th}>Tipo</th>
                  <th style={styles.th}>Finalità</th>
                  <th style={styles.th}>Durata</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={styles.td}>
                    <span style={styles.code}>sb-*-auth-token</span>
                  </td>
                  <td style={styles.tdSecondary}>Necessario</td>
                  <td style={styles.td}>Autenticazione utente (Supabase Auth)</td>
                  <td style={styles.tdSecondary}>Fino a 400 giorni, rinnovabile; la sessione può terminare prima per logout, scadenza o revoca</td>
                </tr>
                <tr>
                  <td style={styles.td}>
                    <span style={styles.code}>cmps_admin_session</span>
                  </td>
                  <td style={styles.tdSecondary}>Necessario</td>
                  <td style={styles.td}>Sessione di autenticazione amministratore</td>
                  <td style={styles.tdSecondary}>7 giorni</td>
                </tr>
                <tr>
                  <td style={styles.td}><span style={styles.code}>cm_language</span></td>
                  <td style={styles.tdSecondary}>Preferenza</td>
                  <td style={styles.td}>Lingua scelta per il sito</td>
                  <td style={styles.tdSecondary}>1 anno</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 style={styles.h3}>Archiviazione sul dispositivo</h3>
          <p style={styles.p}>
            RideLokals utilizza il localStorage del browser per salvare
            preferenze dell&apos;interfaccia e l’avvenuta chiusura dell’avviso cookie.
            I preferiti salvati senza account restano nel browser e possono essere
            sincronizzati con l’account quando accedi. Lo stato di esplorazione
            può essere conservato nella sessione del browser. Puoi cancellare
            questi dati dalle impostazioni del browser; la cancellazione locale
            non elimina automaticamente i dati già sincronizzati con l’account.
          </p>
          <p style={styles.p}>Le bozze degli spot, comprese le fotografie selezionate, sono conservate in IndexedDB sul dispositivo e separate per account. Se compili uno spot prima di accedere, la bozza resta sul dispositivo e passa all’account con cui accedi per inviarla. Sono recuperabili per sette giorni; una bozza scaduta viene eliminata alla successiva apertura. Puoi eliminarle dal modulo “Aggiungi spot” o dalle impostazioni del browser. Il link di una selezione “Da girare” contiene gli identificativi degli spot scelti, senza il nome del tuo account: chi lo riceve può inoltrarlo.</p>
        </section>

        {/* -------------------------------------------------------- */}
        {/*  9. Ultimo aggiornamento                                  */}
        {/* -------------------------------------------------------- */}
        <section style={styles.section}>
          <h2 style={styles.h2}>9. Ultimo aggiornamento</h2>
          <p style={styles.p}>
            La presente informativa è stata aggiornata l&apos;ultima volta a{' '}
            <strong>25 dicembre 2026</strong>.
          </p>
          <p style={styles.p}>
            Il titolare si riserva il diritto di modificare la presente
            informativa in qualsiasi momento. Le modifiche saranno pubblicate su
            questa pagina con indicazione della data di ultimo aggiornamento.
          </p>
        </section>

        {/* Divider */}
        <hr style={styles.divider} />

        {/* Footer link */}
        <div style={{ textAlign: 'center', marginBottom: 40 }}>
          <Link href="/" style={styles.backLink}>
            ← Torna alla mappa
          </Link>
        </div>
      </div>
    </main>
  );
}
