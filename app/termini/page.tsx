import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import SecondaryPage from '@/components/SecondaryPage';
import page from '@/components/SecondaryPage.module.css';
import { APP_CONFIG, LINKS } from '@/lib/constants';
import styles from './termini.module.css';

/* Condizioni del servizio. Descrivono quello che il sito fa davvero: se cambia
   la moderazione, la cancellazione account o l'eta' minima, va aggiornata. */

export const metadata: Metadata = {
  title: 'Termini d’uso',
  description: 'Account, sicurezza negli spot, foto, moderazione e chiusura dell’account su Lokals Maps.',
  alternates: { canonical: `${APP_CONFIG.url}/termini` },
};

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return <section id={id} className={page.section}><h2 className={page.sectionHeading}>{title}</h2><div className={styles.text}>{children}</div></section>;
}

export default function TerminiPage() {
  return (
    <SecondaryPage title="Termini d’uso" intro="Le condizioni per usare Lokals Maps. Creando un account le accetti. Ultimo aggiornamento: 25 dicembre 2026.">
      <Section title="1. Chi gestisce il sito">
        <p>Lokals Maps è un progetto di Christian Ceresato. Per qualsiasi cosa scrivi a <a href={LINKS.mailContact}>{APP_CONFIG.adminEmail}</a>, in italiano o in inglese. È anche il punto di contatto per le autorità.</p>
        <p>Il sito è gratuito. Può cambiare, fermarsi per un po’ o chiudere. Se chiude, lo scrivo qui con anticipo quando è possibile.</p>
      </Section>

      <Section title="2. Il tuo account">
        <p>La mappa si guarda senza account. Per pubblicare serve un account e devi avere almeno 14 anni. Se sei minorenne, parlane con i tuoi genitori prima di pubblicare foto o darti appuntamento con altri rider.</p>
        <p>Usa dati veri, tieni la password per te e avvisami se qualcuno entra al posto tuo.</p>
      </Section>

      <Section title="3. Girare è una tua responsabilità" id="sicurezza">
        <p>Gli spot li aggiungono i rider. Io controllo quello che arriva, ma non vado sul posto: posizione, condizioni e accesso possono essere sbagliati o cambiati.</p>
        <p>Prima di girare guarda lo spot di persona, rispetta divieti e proprietà private e usa le protezioni. BMX, skate e scooter possono causare infortuni gravi. Decidi tu se uno spot è alla tua portata.</p>
        <p>Uno spot sulla mappa non è un invito, un permesso o una garanzia di sicurezza. Non rispondo di infortuni, danni o multe che dipendono da come o dove giri. Restano ferme le responsabilità che la legge non permette di escludere, come quelle per dolo o colpa grave.</p>
      </Section>

      <Section title="4. Quello che pubblichi" id="contenuti">
        <p>Foto e testi restano tuoi. Mi dai il permesso gratuito e non esclusivo di salvarli, ridimensionarli e mostrarli su Lokals Maps e nelle anteprime dei suoi link. Per qualsiasi altro uso ti chiedo prima.</p>
        <p>Il permesso finisce quando il contenuto viene tolto. Se cancelli l’account, gli spot approvati e le loro foto restano sulla mappa in forma anonima. Se vuoi togliere anche quelli, scrivimi.</p>
        <p>Pubblica solo cose tue o che hai il permesso di usare. Sono vietati:</p>
        <ul>
          <li>contenuti illegali, minacce, odio, molestie e spam</li>
          <li>spot in proprietà private o in posti dove è vietato entrare</li>
          <li>foto di altri, senza il loro permesso</li>
          <li>volti riconoscibili senza consenso, minorenni senza il consenso dei genitori, targhe leggibili</li>
          <li>dati personali di altre persone</li>
          <li>copie in blocco della mappa e tentativi di aggirare la sicurezza del sito</li>
        </ul>
        <p>Le <Link href="/regole">regole della mappa</Link> fanno parte di questi termini.</p>
      </Section>

      <Section title="5. Come modero" id="moderazione">
        <p>Spot, foto, eventi e post li guardo prima che vadano online. I commenti escono subito e li controllo dopo. Alcuni controlli automatici sulle foto mi aiutano, ma la decisione è sempre di una persona.</p>
        <p>Se rifiuto o tolgo qualcosa, ti scrivo il motivo all’email dell’account. Puoi rispondere a quella email e riguardo la decisione. Puoi sempre rivolgerti a un giudice.</p>
        <p>Chiunque può <Link href="/segnala">segnalare un contenuto</Link>, anche senza account. Guardo ogni segnalazione e, se mi lasci l’email, ti dico cosa ho deciso e perché.</p>
      </Section>

      <Section title="6. Chiusura dell’account" id="chiusura">
        <p>Puoi cancellare l’account quando vuoi, dalla modifica del tuo profilo. Cosa succede ai dati è scritto nella <Link href="/privacy">privacy policy</Link>.</p>
        <p>Posso togliere contenuti, sospendere o chiudere un account se viola questi termini in modo grave o ripetuto. Guardo quante volte è successo, quanto è grave e se è stato fatto apposta. Ti scrivo il motivo prima, oppure subito dopo quando c’è un rischio per qualcuno o un obbligo di legge. Vale anche per chi manda di continuo segnalazioni false.</p>
      </Section>

      <Section title="7. Eventi, incontri e altri siti">
        <p>Gli eventi li organizzano altri, salvo dove è scritto diversamente. Controlla date e condizioni con chi organizza. I link portano a siti che non gestisco.</p>
        <p>Gli altri rider non li verifico. Se ti dai appuntamento, scegli un posto pubblico e dillo a qualcuno.</p>
      </Section>

      <Section title="8. Modifiche e legge">
        <p>Se cambio questi termini aggiorno la data in alto. Per i cambiamenti importanti ti avviso prima, sul sito o per email. Se non sei d’accordo puoi cancellare l’account.</p>
        <p>Vale la legge italiana. Se sei un consumatore, restano validi i diritti che ti dà la legge del Paese in cui vivi e il giudice competente è quello del tuo luogo di residenza.</p>
      </Section>
    </SecondaryPage>
  );
}
